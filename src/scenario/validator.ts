/**
 * Cross-scenario validation for FlowProof.
 * Validates scenario consistency and references.
 */

import { Result, ok, err } from '../utils/result.js';
import { createError, type FlowProofError } from '../types/errors.js';
import type { Scenario } from './schema.js';
import type { FlowProofConfig } from '../config/schema.js';

export interface ScenarioValidationContext {
  readonly config: FlowProofConfig;
  readonly allScenarios: readonly Scenario[];
}

/**
 * Check for duplicate scenario IDs.
 */
function validateUniqueIds(
  scenarios: readonly Scenario[]
): Result<void, FlowProofError> {
  const idMap = new Map<string, string[]>();

  for (const scenario of scenarios) {
    const existing = idMap.get(scenario.id);
    if (existing) {
      existing.push(scenario.name);
    } else {
      idMap.set(scenario.id, [scenario.name]);
    }
  }

  for (const [id, names] of idMap) {
    if (names.length > 1) {
      return err(
        createError(
          'SCN_ID_DUPLICATE',
          `Duplicate scenario ID "${id}" found in: ${names.join(', ')}`,
          { id, scenarios: names }
        )
      );
    }
  }

  return ok(undefined);
}

/**
 * Validate that scenario roles exist in config.
 */
function validateRoles(
  scenarios: readonly Scenario[],
  config: FlowProofConfig
): Result<void, FlowProofError> {
  const availableRoles = new Set(Object.keys(config.auth.roles));

  for (const scenario of scenarios) {
    if (scenario.role) {
      if (!availableRoles.has(scenario.role)) {
        return err(
          createError(
            'SCN_ROLE_NOT_FOUND',
            `Scenario "${scenario.id}" references undefined role "${scenario.role}"`,
            {
              scenarioId: scenario.id,
              role: scenario.role,
              availableRoles: Array.from(availableRoles),
            }
          )
        );
      }
    } else if (config.auth.strategy !== 'none') {
      // Role is required when auth is configured
      return err(
        createError(
          'SCN_ROLE_NOT_FOUND',
          `Scenario "${scenario.id}" requires a role when auth.strategy is "${config.auth.strategy}"`,
          {
            scenarioId: scenario.id,
            authStrategy: config.auth.strategy,
            availableRoles: Array.from(availableRoles),
          }
        )
      );
    }
  }

  return ok(undefined);
}

/**
 * Validate step action field requirements.
 */
function validateStepActions(scenario: Scenario): Result<void, FlowProofError> {
  for (let i = 0; i < scenario.steps.length; i++) {
    const step = scenario.steps[i];
    if (step === undefined) continue;

    switch (step.action) {
      case 'goto':
        if (!('url' in step) || !step.url) {
          return err(
            createError(
              'SCN_ACTION_FIELDS_MISSING',
              `Step ${i + 1} "${step.name}" in scenario "${scenario.id}": goto action requires "url" field`,
              { scenarioId: scenario.id, stepIndex: i, stepName: step.name, action: 'goto' }
            )
          );
        }
        break;

      case 'click':
        if (!('selector' in step) || !step.selector) {
          return err(
            createError(
              'SCN_ACTION_FIELDS_MISSING',
              `Step ${i + 1} "${step.name}" in scenario "${scenario.id}": click action requires "selector" field`,
              { scenarioId: scenario.id, stepIndex: i, stepName: step.name, action: 'click' }
            )
          );
        }
        break;

      case 'fill': {
        const stepName = step.name;
        if (!('selector' in step) || !step.selector) {
          return err(
            createError(
              'SCN_ACTION_FIELDS_MISSING',
              `Step ${i + 1} "${stepName}" in scenario "${scenario.id}": fill action requires "selector" field`,
              { scenarioId: scenario.id, stepIndex: i, stepName, action: 'fill' }
            )
          );
        }
        if (!('value' in step)) {
          return err(
            createError(
              'SCN_ACTION_FIELDS_MISSING',
              `Step ${i + 1} "${stepName}" in scenario "${scenario.id}": fill action requires "value" field`,
              { scenarioId: scenario.id, stepIndex: i, stepName, action: 'fill' }
            )
          );
        }
        break;
      }

      case 'wait':
        if (!('for' in step) || !step.for) {
          return err(
            createError(
              'SCN_ACTION_FIELDS_MISSING',
              `Step ${i + 1} "${step.name}" in scenario "${scenario.id}": wait action requires "for" field`,
              { scenarioId: scenario.id, stepIndex: i, stepName: step.name, action: 'wait' }
            )
          );
        }
        if (step.for === 'selector' && (!('selector' in step) || !step.selector)) {
          return err(
            createError(
              'SCN_ACTION_FIELDS_MISSING',
              `Step ${i + 1} "${step.name}" in scenario "${scenario.id}": wait for selector requires "selector" field`,
              { scenarioId: scenario.id, stepIndex: i, stepName: step.name, action: 'wait' }
            )
          );
        }
        if (step.for === 'url' && (!('url' in step) || !step.url)) {
          return err(
            createError(
              'SCN_ACTION_FIELDS_MISSING',
              `Step ${i + 1} "${step.name}" in scenario "${scenario.id}": wait for url requires "url" field`,
              { scenarioId: scenario.id, stepIndex: i, stepName: step.name, action: 'wait' }
            )
          );
        }
        if (step.for === 'duration' && (!('duration_ms' in step) || !step.duration_ms)) {
          return err(
            createError(
              'SCN_ACTION_FIELDS_MISSING',
              `Step ${i + 1} "${step.name}" in scenario "${scenario.id}": wait for duration requires "duration_ms" field`,
              { scenarioId: scenario.id, stepIndex: i, stepName: step.name, action: 'wait' }
            )
          );
        }
        break;

      case 'assert':
        if (!('type' in step) || !step.type) {
          return err(
            createError(
              'SCN_ACTION_FIELDS_MISSING',
              `Step ${i + 1} "${step.name}" in scenario "${scenario.id}": assert action requires "type" field`,
              { scenarioId: scenario.id, stepIndex: i, stepName: step.name, action: 'assert' }
            )
          );
        }
        break;

      case 'api_call':
        if (!('url' in step) || !step.url) {
          return err(
            createError(
              'SCN_ACTION_FIELDS_MISSING',
              `Step ${i + 1} "${step.name}" in scenario "${scenario.id}": api_call action requires "url" field`,
              { scenarioId: scenario.id, stepIndex: i, stepName: step.name, action: 'api_call' }
            )
          );
        }
        break;
    }
  }

  return ok(undefined);
}

/**
 * Validate all scenarios.
 */
export function validateScenarios(
  scenarios: readonly Scenario[],
  config: FlowProofConfig
): Result<void, FlowProofError> {
  // Check for duplicate IDs
  const uniqueResult = validateUniqueIds(scenarios);
  if (uniqueResult.isErr()) {
    return uniqueResult;
  }

  // Check roles
  const rolesResult = validateRoles(scenarios, config);
  if (rolesResult.isErr()) {
    return rolesResult;
  }

  // Validate each scenario's steps
  for (const scenario of scenarios) {
    const stepResult = validateStepActions(scenario);
    if (stepResult.isErr()) {
      return stepResult;
    }
  }

  return ok(undefined);
}

/**
 * Get all validation errors (doesn't stop at first error).
 */
export function getAllScenarioErrors(
  scenarios: readonly Scenario[],
  config: FlowProofConfig
): FlowProofError[] {
  const errors: FlowProofError[] = [];

  // Check for duplicate IDs
  const uniqueResult = validateUniqueIds(scenarios);
  if (uniqueResult.isErr()) {
    errors.push(uniqueResult.error);
  }

  // Check roles
  const rolesResult = validateRoles(scenarios, config);
  if (rolesResult.isErr()) {
    errors.push(rolesResult.error);
  }

  // Validate each scenario's steps
  for (const scenario of scenarios) {
    const stepResult = validateStepActions(scenario);
    if (stepResult.isErr()) {
      errors.push(stepResult.error);
    }
  }

  return errors;
}

/**
 * Filter scenarios by tags.
 */
export function filterByTags(
  scenarios: readonly Scenario[],
  includeTags: readonly string[]
): Scenario[] {
  if (includeTags.length === 0) {
    return [...scenarios];
  }

  const includeSet = new Set(includeTags);
  return scenarios.filter((scenario) => {
    const scenarioTags = scenario.tags ?? [];
    return scenarioTags.some((tag) => includeSet.has(tag));
  });
}

/**
 * Filter scenarios by ID.
 */
export function filterById(
  scenarios: readonly Scenario[],
  id: string
): Scenario | undefined {
  return scenarios.find((s) => s.id === id);
}
