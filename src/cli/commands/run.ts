/**
 * Run command for FlowProof CLI.
 * Executes test scenarios with full test runner orchestration.
 */

import { resolve } from 'node:path';
import { loadConfig } from '../../config/loader.js';
import { loadScenariosSync } from '../../scenario/loader.js';
import { validateScenarios, filterByTags, filterById } from '../../scenario/validator.js';
import { SafetyChecker } from '../../safety/checker.js';
import { createTestRunner } from '../../runner/index.js';
import { generateReports } from '../../report/generator.js';
import { createSummarizer } from '../../llm/summarizer.js';
import {
  printHeader,
  printSubheader,
  printScenarioStart,
  printScenarioResult,
  printStepResult,
  printRunSummary,
  printError,
  Symbols,
} from '../output.js';
import type { FlowProofError } from '../../types/errors.js';
import type { RunSummary } from '../../types/result.js';
import type { RunMetadata } from '../../report/json.js';

export interface RunOptions {
  readonly configPath?: string;
  readonly tags?: string[];
  readonly scenario?: string;
  readonly headless?: boolean;
  readonly skipReports?: boolean;
}

export interface RunResult {
  readonly success: boolean;
  readonly summary: RunSummary;
  readonly errors: readonly FlowProofError[];
  readonly reportPaths?: {
    readonly json?: string;
    readonly html?: string;
  };
}

/**
 * Execute the run command.
 */
export async function run(options: RunOptions = {}): Promise<RunResult> {
  printHeader('FlowProof Run');

  const errors: FlowProofError[] = [];
  const startTime = Date.now();

  // Load config
  console.log(`${Symbols.info} Loading configuration...`);
  const configResult = loadConfig({
    configPath: options.configPath,
  });

  if (configResult.isErr()) {
    errors.push(configResult.error);
    printError(configResult.error);
    return {
      success: false,
      summary: {
        total: 0,
        passed: 0,
        failed: 0,
        skipped: 0,
        duration_ms: Date.now() - startTime,
      },
      errors,
    };
  }

  const { config, configPath, configDir } = configResult.value;
  console.log(`  ${Symbols.pass} Config: ${configPath}`);

  // Override headless if specified
  if (options.headless !== undefined) {
    (config.runner as { headless: boolean }).headless = options.headless;
  }

  // Safety pre-check
  const safetyChecker = new SafetyChecker({
    safety: config.safety,
    appUrl: config.project.app_url,
  });

  const safetyResult = safetyChecker.preRunValidation();
  if (!safetyResult.passed) {
    console.log(`${Symbols.fail} Safety check failed`);
    for (const error of safetyResult.errors) {
      printError(error);
    }
    return {
      success: false,
      summary: {
        total: 0,
        passed: 0,
        failed: 0,
        skipped: 0,
        duration_ms: Date.now() - startTime,
      },
      errors: safetyResult.errors,
    };
  }

  // Load scenarios
  console.log(`${Symbols.info} Loading scenarios...`);
  const scenariosDir = resolve(configDir, config.project.scenarios_dir);
  const loadResult = loadScenariosSync({
    scenariosDir,
    baseDir: configDir,
  });

  if (loadResult.errors.length > 0) {
    console.log(`${Symbols.fail} Failed to load scenarios`);
    for (const error of loadResult.errors) {
      printError(error);
    }
    return {
      success: false,
      summary: {
        total: 0,
        passed: 0,
        failed: 0,
        skipped: 0,
        duration_ms: Date.now() - startTime,
      },
      errors: loadResult.errors,
    };
  }

  // Filter scenarios
  let scenarios = loadResult.scenarios.map((s) => s.scenario);

  if (options.scenario) {
    const filtered = filterById(scenarios, options.scenario);
    if (!filtered) {
      console.log(`${Symbols.fail} Scenario "${options.scenario}" not found`);
      return {
        success: false,
        summary: {
          total: 0,
          passed: 0,
          failed: 0,
          skipped: 0,
          duration_ms: Date.now() - startTime,
        },
        errors: [],
      };
    }
    scenarios = [filtered];
  } else if (options.tags && options.tags.length > 0) {
    scenarios = filterByTags(scenarios, options.tags);
    console.log(`  ${Symbols.info} Filtered by tags: ${options.tags.join(', ')}`);
  }

  console.log(`  ${Symbols.pass} Found ${scenarios.length} scenario(s) to run`);

  if (scenarios.length === 0) {
    return {
      success: true,
      summary: {
        total: 0,
        passed: 0,
        failed: 0,
        skipped: 0,
        duration_ms: Date.now() - startTime,
      },
      errors: [],
    };
  }

  // Validate scenarios
  const validationResult = validateScenarios(scenarios, config);
  if (validationResult.isErr()) {
    printError(validationResult.error);
    return {
      success: false,
      summary: {
        total: scenarios.length,
        passed: 0,
        failed: 0,
        skipped: scenarios.length,
        duration_ms: Date.now() - startTime,
      },
      errors: [validationResult.error],
    };
  }

  // Create test runner
  const outputDir = resolve(configDir, config.report.output_dir);
  const runner = createTestRunner({
    config,
    configDir,
    outputDir,
  });

  // Initialize browser
  console.log(`${Symbols.info} Launching browser...`);
  const initResult = await runner.initialize();
  if (initResult.isErr()) {
    printError(initResult.error);
    return {
      success: false,
      summary: {
        total: scenarios.length,
        passed: 0,
        failed: 0,
        skipped: scenarios.length,
        duration_ms: Date.now() - startTime,
      },
      errors: [initResult.error],
    };
  }
  console.log(`  ${Symbols.pass} Browser launched`);

  // Run scenarios
  printSubheader(`Running ${scenarios.length} scenario(s)`);

  const runResult = await runner.runAll(scenarios);

  // Print results for each scenario
  for (const scenarioResult of runResult.scenarios) {
    const { result } = scenarioResult;
    printScenarioStart(result.id, result.name);

    for (const step of result.steps) {
      printStepResult(step.index + 1, step.name, step.status, step.duration_ms);
      if (step.error) {
        console.log(`      ${Symbols.fail} ${step.error.code}: ${step.error.message}`);
        console.log(`      ${Symbols.info} ${step.error.suggestion}`);
      }
    }

    printScenarioResult(result.status, result.duration_ms);
    console.log();
  }

  // Cleanup
  await runner.cleanup();

  const summary: RunSummary = {
    total: scenarios.length,
    passed: runResult.passed,
    failed: runResult.failed,
    skipped: runResult.skipped,
    duration_ms: Date.now() - startTime,
  };

  printRunSummary(summary);

  // Generate reports
  let reportPaths: RunResult['reportPaths'];

  if (!options.skipReports) {
    console.log();
    console.log(`${Symbols.info} Generating reports...`);

    const metadata: RunMetadata = {
      timestamp: new Date().toISOString(),
      duration_ms: summary.duration_ms,
      projectName: config.project.name,
      appUrl: config.project.app_url,
      browser: config.runner.browser,
      viewport: config.runner.viewport,
    };

    // Try to generate LLM summary if configured
    let llmSummary;
    if (config.llm.features.run_summaries && runResult.failed > 0) {
      try {
        const summarizer = createSummarizer(config.llm.api_key, {
          model: config.llm.model,
        });

        const summaryInput = {
          projectName: config.project.name,
          totalScenarios: summary.total,
          passed: summary.passed,
          failed: summary.failed,
          skipped: summary.skipped,
          totalDuration_ms: summary.duration_ms,
          scenarios: runResult.scenarios.map((s) => ({
            id: s.result.id,
            name: s.result.name,
            status: s.result.status,
            duration_ms: s.result.duration_ms,
            stepCount: s.result.steps.length,
            error: s.result.steps.find((st) => st.error)?.error
              ? {
                  code: s.result.steps.find((st) => st.error)!.error!.code,
                  message: s.result.steps.find((st) => st.error)!.error!.message,
                  category: s.result.steps.find((st) => st.error)!.error!.category,
                }
              : undefined,
            failedStep: s.result.steps.find((st) => st.status === 'failed')
              ? {
                  name: s.result.steps.find((st) => st.status === 'failed')!.name,
                  action: s.result.steps.find((st) => st.status === 'failed')!.action,
                }
              : undefined,
          })),
        };

        const summaryResult = await summarizer.summarize(summaryInput);
        if (summaryResult.isOk()) {
          llmSummary = summaryResult.value.summary;
          console.log(`  ${Symbols.pass} AI summary generated`);
        }
      } catch {
        console.log(`  ${Symbols.warn} AI summary generation failed (non-fatal)`);
      }
    }

    const scenarioResults = runResult.scenarios.map((s) => s.result);
    const reportResult = await generateReports(
      config.report,
      metadata,
      scenarioResults,
      llmSummary
    );

    if (reportResult.isOk()) {
      reportPaths = {
        json: reportResult.value.json,
        html: reportResult.value.html,
      };

      if (reportPaths.json) {
        console.log(`  ${Symbols.pass} JSON: ${reportPaths.json}`);
      }
      if (reportPaths.html) {
        console.log(`  ${Symbols.pass} HTML: ${reportPaths.html}`);
      }
    } else {
      console.log(`  ${Symbols.warn} Report generation failed: ${reportResult.error.message}`);
    }
  }

  return {
    success: runResult.failed === 0,
    summary,
    errors,
    reportPaths,
  };
}
