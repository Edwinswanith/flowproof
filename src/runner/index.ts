/**
 * Test runner orchestration for FlowProof.
 * Coordinates browser management, scenario execution, and evidence collection.
 */

export * from './browser.js';
export * from './context.js';
export * from './actions/index.js';

import type { BrowserContext, Page } from 'playwright';
import { Result, ok, err } from '../utils/result.js';
import { createError, type FlowProofError } from '../types/errors.js';
import { logger } from '../utils/logger.js';
import type { FlowProofConfig } from '../config/schema.js';
import type { ParsedScenario } from '../scenario/schema.js';
import { createBrowser, closeBrowser, type BrowserInstance } from './browser.js';
import { createContext, closeContext } from './context.js';
import { executeAction, type ActionContext } from './actions/index.js';
import { authenticate, type AuthContext } from '../auth/index.js';
import { executeReset, willReset } from '../reset/index.js';
import { SafetyChecker } from '../safety/checker.js';
import { createVariableStore } from '../variables/store.js';
import { createEvidenceCollector, shouldRecordVideo } from '../evidence/collector.js';
import { getVideoContextConfig } from '../evidence/video.js';
import type { ScenarioResult, StepResult } from '../report/json.js';
import type { ValidatedErrorAnalysis } from '../llm/error-analyzer.js';

export interface RunnerConfig {
  readonly config: FlowProofConfig;
  readonly configDir: string;
  readonly outputDir: string;
}

export interface ScenarioRunResult {
  readonly scenario: ParsedScenario;
  readonly result: ScenarioResult;
  readonly llmAnalysis?: ValidatedErrorAnalysis;
}

export interface TestRunResult {
  readonly scenarios: readonly ScenarioRunResult[];
  readonly duration_ms: number;
  readonly passed: number;
  readonly failed: number;
  readonly skipped: number;
}

/**
 * Test runner orchestrator.
 */
export class TestRunner {
  private readonly config: FlowProofConfig;
  private readonly configDir: string;
  private readonly outputDir: string;
  private readonly safetyChecker: SafetyChecker;
  private browser?: BrowserInstance;

  constructor(runnerConfig: RunnerConfig) {
    this.config = runnerConfig.config;
    this.configDir = runnerConfig.configDir;
    this.outputDir = runnerConfig.outputDir;
    this.safetyChecker = new SafetyChecker({
      safety: this.config.safety,
      appUrl: this.config.project.app_url,
    });
  }

  /**
   * Initialize the runner (launch browser).
   */
  async initialize(): Promise<Result<void, FlowProofError>> {
    logger.info(
      { browser: this.config.runner.browser, headless: this.config.runner.headless },
      'Initializing test runner'
    );

    const browserResult = await createBrowser({
      browserType: this.config.runner.browser,
      headless: this.config.runner.headless,
    });

    if (browserResult.isErr()) {
      return browserResult;
    }

    this.browser = browserResult.value;
    return ok(undefined);
  }

  /**
   * Run all scenarios.
   */
  async runAll(scenarios: readonly ParsedScenario[]): Promise<TestRunResult> {
    const startTime = Date.now();
    const results: ScenarioRunResult[] = [];

    for (const scenario of scenarios) {
      const result = await this.runScenario(scenario);
      results.push(result);
    }

    const passed = results.filter((r) => r.result.status === 'passed').length;
    const failed = results.filter((r) => r.result.status === 'failed').length;
    const skipped = results.filter((r) => r.result.status === 'skipped').length;

    return {
      scenarios: results,
      duration_ms: Date.now() - startTime,
      passed,
      failed,
      skipped,
    };
  }

  /**
   * Run a single scenario.
   */
  async runScenario(scenario: ParsedScenario): Promise<ScenarioRunResult> {
    const startTime = Date.now();

    logger.info({ scenarioId: scenario.id, name: scenario.name }, 'Starting scenario');

    // Pre-validate scenario against safety rules
    const safetyResult = this.safetyChecker.validateScenario(scenario);
    if (!safetyResult.passed) {
      return {
        scenario,
        result: {
          id: scenario.id,
          name: scenario.name,
          role: scenario.role ?? 'none',
          tags: scenario.tags ?? [],
          status: 'skipped',
          duration_ms: Date.now() - startTime,
          steps: [],
        },
      };
    }

    if (!this.browser) {
      return {
        scenario,
        result: {
          id: scenario.id,
          name: scenario.name,
          role: scenario.role ?? 'none',
          tags: scenario.tags ?? [],
          status: 'failed',
          duration_ms: Date.now() - startTime,
          steps: [{
            index: 0,
            name: 'Initialize',
            action: 'setup',
            status: 'failed',
            duration_ms: 0,
            error: {
              code: 'UNKNOWN_ERROR',
              category: 'UNKNOWN',
              message: 'Browser not initialized',
              suggestion: 'Call initialize() before running scenarios',
            },
          }],
        },
      };
    }

    // Create context
    const videoConfig = shouldRecordVideo(this.config.evidence)
      ? getVideoContextConfig(
          this.outputDir,
          true,
          this.config.runner.viewport
        )
      : undefined;

    const contextResult = await createContext({
      browser: this.browser.browser,
      viewport: this.config.runner.viewport,
      video: videoConfig,
    });

    if (contextResult.isErr()) {
      return {
        scenario,
        result: {
          id: scenario.id,
          name: scenario.name,
          role: scenario.role ?? 'none',
          tags: scenario.tags ?? [],
          status: 'failed',
          duration_ms: Date.now() - startTime,
          steps: [],
        },
      };
    }

    const { context, page } = contextResult.value;

    // Initialize evidence collector
    const evidenceCollector = createEvidenceCollector(
      context,
      this.outputDir,
      this.config.evidence,
      scenario.id
    );
    await evidenceCollector.initialize();

    // Create variable store
    const variableStore = createVariableStore();

    // Execute reset before scenario (if configured)
    if (willReset(this.config.reset, 'before')) {
      const resetResult = await executeReset(
        {
          config: this.config.reset,
          appUrl: this.config.project.app_url,
          cwd: this.configDir,
        },
        'before'
      );

      if (resetResult.isErr()) {
        await closeContext(context);
        return {
          scenario,
          result: {
            id: scenario.id,
            name: scenario.name,
            role: scenario.role ?? 'none',
            tags: scenario.tags ?? [],
            status: 'failed',
            duration_ms: Date.now() - startTime,
            steps: [{
              index: 0,
              name: 'Reset',
              action: 'reset',
              status: 'failed',
              duration_ms: 0,
              error: {
                code: resetResult.error.code,
                category: resetResult.error.category,
                message: resetResult.error.message,
                suggestion: resetResult.error.suggestion,
              },
            }],
          },
        };
      }
    }

    // Authenticate if role is specified
    let authContext: AuthContext | undefined;
    if (scenario.role && this.config.auth.strategy !== 'none') {
      const authResult = await authenticate({
        page,
        context,
        config: this.config.auth,
        role: scenario.role,
        appUrl: this.config.project.app_url,
        timeout_ms: this.config.runner.timeouts.default_ms,
      });

      if (authResult.isErr()) {
        await closeContext(context);
        return {
          scenario,
          result: {
            id: scenario.id,
            name: scenario.name,
            role: scenario.role,
            tags: scenario.tags ?? [],
            status: 'failed',
            duration_ms: Date.now() - startTime,
            steps: [{
              index: 0,
              name: 'Authentication',
              action: 'auth',
              status: 'failed',
              duration_ms: 0,
              error: {
                code: authResult.error.code,
                category: authResult.error.category,
                message: authResult.error.message,
                suggestion: authResult.error.suggestion,
              },
            }],
          },
        };
      }

      authContext = authResult.value;
    }

    // Execute steps
    const stepResults: StepResult[] = [];
    let scenarioFailed = false;

    for (let i = 0; i < scenario.steps.length; i++) {
      const step = scenario.steps[i]!;
      const stepStartTime = Date.now();

      if (scenarioFailed) {
        // Skip remaining steps after failure
        stepResults.push({
          index: i,
          name: step.name,
          action: step.action,
          status: 'skipped',
          duration_ms: 0,
        });
        continue;
      }

      logger.debug({ scenarioId: scenario.id, stepIndex: i, stepName: step.name }, 'Executing step');

      const actionCtx: ActionContext = {
        page,
        context,
        appUrl: this.config.project.app_url,
        timeout_ms: scenario.timeout_ms ?? this.config.runner.timeouts.default_ms,
        variableStore,
        authHeaders: authContext?.headers,
      };

      const actionResult = await executeAction(step, actionCtx);
      const stepDuration = Date.now() - stepStartTime;

      if (actionResult.isErr()) {
        scenarioFailed = true;
        evidenceCollector.markFailed();

        // Capture failure evidence
        await evidenceCollector.onStepFailed(page, i, step.name);

        const error = actionResult.error;
        stepResults.push({
          index: i,
          name: step.name,
          action: step.action,
          status: 'failed',
          duration_ms: stepDuration,
          selector: 'selector' in step ? step.selector : undefined,
          url: 'url' in step ? step.url : undefined,
          error: {
            code: error.code,
            category: error.category,
            message: error.message,
            suggestion: error.suggestion,
          },
        });
      } else {
        // Capture step evidence
        const stepEvidence = await evidenceCollector.onStepComplete(page, i, step.name);

        stepResults.push({
          index: i,
          name: step.name,
          action: step.action,
          status: 'passed',
          duration_ms: stepDuration,
          selector: 'selector' in step ? step.selector : undefined,
          url: 'url' in step ? step.url : undefined,
          screenshot: stepEvidence.screenshot?.path,
        });
      }
    }

    // Finalize evidence
    const evidence = await evidenceCollector.finalize(page);

    // Execute reset after scenario (if configured)
    if (willReset(this.config.reset, 'after')) {
      await executeReset(
        {
          config: this.config.reset,
          appUrl: this.config.project.app_url,
          cwd: this.configDir,
        },
        'after'
      );
    }

    // Close context
    await closeContext(context);

    const scenarioStatus = scenarioFailed ? 'failed' : 'passed';
    const duration_ms = Date.now() - startTime;

    logger.info(
      { scenarioId: scenario.id, status: scenarioStatus, duration_ms },
      'Scenario completed'
    );

    return {
      scenario,
      result: {
        id: scenario.id,
        name: scenario.name,
        role: scenario.role ?? 'none',
        tags: scenario.tags ?? [],
        status: scenarioStatus,
        duration_ms,
        steps: stepResults,
        evidence,
      },
    };
  }

  /**
   * Clean up runner resources.
   */
  async cleanup(): Promise<void> {
    if (this.browser) {
      await closeBrowser(this.browser);
      this.browser = undefined;
    }
    logger.info({}, 'Test runner cleanup complete');
  }
}

/**
 * Create a test runner instance.
 */
export function createTestRunner(config: RunnerConfig): TestRunner {
  return new TestRunner(config);
}
