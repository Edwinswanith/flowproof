/**
 * Safety checker for FlowProof.
 * Orchestrates all safety validations.
 */

import { Result, ok, err } from '../utils/result.js';
import { createError, type FlowProofError } from '../types/errors.js';
import type { SafetyConfig } from '../config/schema.js';
import type { Step, Scenario } from '../scenario/schema.js';
import { UrlGuard } from './url-guard.js';
import { SelectorGuard, type SelectorValidationResult } from './selector-guard.js';

export interface SafetyCheckerConfig {
  readonly safety: SafetyConfig;
  readonly appUrl: string;
}

export interface SafetyCheckResult {
  readonly passed: boolean;
  readonly errors: readonly FlowProofError[];
  readonly warnings: readonly string[];
}

/**
 * Safety checker orchestrating all safety validations.
 */
export class SafetyChecker {
  private readonly urlGuard: UrlGuard;
  private readonly selectorGuard: SelectorGuard;
  private readonly forbidForceActions: boolean;
  private readonly maxScenarioMs: number;
  private readonly maxStepMs: number;

  constructor(config: SafetyCheckerConfig) {
    this.urlGuard = UrlGuard.fromConfig(config.safety, config.appUrl);
    this.selectorGuard = SelectorGuard.fromConfig(config.safety);
    this.forbidForceActions = config.safety.forbid_force_actions;
    this.maxScenarioMs = config.safety.max_scenario_ms;
    this.maxStepMs = config.safety.max_step_ms;
  }

  /**
   * Validate that the app URL is allowed (pre-run check).
   */
  validateAppUrl(): Result<void, FlowProofError> {
    return this.urlGuard.validateAppUrl();
  }

  /**
   * Validate a URL (for goto and api_call actions).
   */
  validateUrl(url: string): Result<void, FlowProofError> {
    return this.urlGuard.validate(url);
  }

  /**
   * Validate a selector (for click, fill, wait actions).
   */
  validateSelector(selector: string): Result<SelectorValidationResult, FlowProofError> {
    return this.selectorGuard.validate(selector);
  }

  /**
   * Validate force action (for click with force: true).
   */
  validateForceAction(force: boolean): Result<void, FlowProofError> {
    if (force && this.forbidForceActions) {
      return err(
        createError(
          'SAFETY_FORCE_FORBIDDEN',
          'Force actions are forbidden by safety configuration',
          { forbidForceActions: this.forbidForceActions }
        )
      );
    }
    return ok(undefined);
  }

  /**
   * Validate scenario timeout.
   */
  validateScenarioTimeout(timeout_ms?: number): Result<void, FlowProofError> {
    const timeout = timeout_ms ?? this.maxScenarioMs;
    if (timeout > this.maxScenarioMs) {
      return err(
        createError(
          'SAFETY_TIMEOUT_EXCEEDED',
          `Scenario timeout ${timeout}ms exceeds maximum allowed ${this.maxScenarioMs}ms`,
          { timeout_ms: timeout, max_scenario_ms: this.maxScenarioMs }
        )
      );
    }
    return ok(undefined);
  }

  /**
   * Validate step timeout.
   */
  validateStepTimeout(timeout_ms?: number): Result<void, FlowProofError> {
    const timeout = timeout_ms ?? this.maxStepMs;
    if (timeout > this.maxStepMs) {
      return err(
        createError(
          'SAFETY_TIMEOUT_EXCEEDED',
          `Step timeout ${timeout}ms exceeds maximum allowed ${this.maxStepMs}ms`,
          { timeout_ms: timeout, max_step_ms: this.maxStepMs }
        )
      );
    }
    return ok(undefined);
  }

  /**
   * Validate a step before execution.
   */
  validateStep(step: Step): SafetyCheckResult {
    const errors: FlowProofError[] = [];
    const warnings: string[] = [];

    // Validate timeout
    if (step.timeout_ms !== undefined) {
      const timeoutResult = this.validateStepTimeout(step.timeout_ms);
      if (timeoutResult.isErr()) {
        errors.push(timeoutResult.error);
      }
    }

    switch (step.action) {
      case 'goto': {
        const urlResult = this.validateUrl(step.url);
        if (urlResult.isErr()) {
          errors.push(urlResult.error);
        }
        break;
      }

      case 'click': {
        const selectorResult = this.validateSelector(step.selector);
        if (selectorResult.isErr()) {
          errors.push(selectorResult.error);
        } else if (selectorResult.value.warning) {
          warnings.push(selectorResult.value.warning);
        }

        if (step.force !== undefined) {
          const forceResult = this.validateForceAction(step.force);
          if (forceResult.isErr()) {
            errors.push(forceResult.error);
          }
        }
        break;
      }

      case 'fill': {
        const selectorResult = this.validateSelector(step.selector);
        if (selectorResult.isErr()) {
          errors.push(selectorResult.error);
        } else if (selectorResult.value.warning) {
          warnings.push(selectorResult.value.warning);
        }
        break;
      }

      case 'wait': {
        if (step.for === 'selector' && step.selector) {
          const selectorResult = this.validateSelector(step.selector);
          if (selectorResult.isErr()) {
            errors.push(selectorResult.error);
          } else if (selectorResult.value.warning) {
            warnings.push(selectorResult.value.warning);
          }
        }
        break;
      }

      case 'assert': {
        if (step.selector) {
          const selectorResult = this.validateSelector(step.selector);
          if (selectorResult.isErr()) {
            errors.push(selectorResult.error);
          } else if (selectorResult.value.warning) {
            warnings.push(selectorResult.value.warning);
          }
        }
        break;
      }

      case 'api_call': {
        const urlResult = this.validateUrl(step.url);
        if (urlResult.isErr()) {
          errors.push(urlResult.error);
        }
        break;
      }
    }

    return {
      passed: errors.length === 0,
      errors,
      warnings,
    };
  }

  /**
   * Validate an entire scenario before execution.
   */
  validateScenario(scenario: Scenario): SafetyCheckResult {
    const errors: FlowProofError[] = [];
    const warnings: string[] = [];

    // Validate scenario timeout
    if (scenario.timeout_ms !== undefined) {
      const timeoutResult = this.validateScenarioTimeout(scenario.timeout_ms);
      if (timeoutResult.isErr()) {
        errors.push(timeoutResult.error);
      }
    }

    // Validate all steps
    for (const step of scenario.steps) {
      const stepResult = this.validateStep(step);
      errors.push(...stepResult.errors);
      warnings.push(...stepResult.warnings);
    }

    return {
      passed: errors.length === 0,
      errors,
      warnings,
    };
  }

  /**
   * Pre-run validation (before any scenarios execute).
   */
  preRunValidation(): SafetyCheckResult {
    const errors: FlowProofError[] = [];
    const warnings: string[] = [];

    // Validate app URL
    const appUrlResult = this.validateAppUrl();
    if (appUrlResult.isErr()) {
      errors.push(appUrlResult.error);
    }

    return {
      passed: errors.length === 0,
      errors,
      warnings,
    };
  }

  /**
   * Get maximum scenario timeout.
   */
  getMaxScenarioMs(): number {
    return this.maxScenarioMs;
  }

  /**
   * Get maximum step timeout.
   */
  getMaxStepMs(): number {
    return this.maxStepMs;
  }
}
