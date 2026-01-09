/**
 * JSON report generator for FlowProof.
 * Generates structured JSON reports for CI/CD integration.
 */

import { writeFile, mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { Result, ok, err } from '../utils/result.js';
import { createError, type FlowProofError } from '../types/errors.js';
import { logger } from '../utils/logger.js';
import { Redactor, createRedactor } from './redactor.js';
import type { EvidenceArtifacts } from '../evidence/collector.js';
import type { ValidatedErrorAnalysis } from '../llm/error-analyzer.js';
import type { RunSummaryOutput } from '../llm/schemas/run-summary.js';

export interface StepResult {
  readonly index: number;
  readonly name: string;
  readonly action: string;
  readonly status: 'passed' | 'failed' | 'skipped';
  readonly duration_ms: number;
  readonly selector?: string;
  readonly url?: string;
  readonly error?: {
    readonly code: string;
    readonly category: string;
    readonly message: string;
    readonly suggestion: string;
  };
  readonly screenshot?: string;
}

export interface ScenarioResult {
  readonly id: string;
  readonly name: string;
  readonly role: string;
  readonly tags: readonly string[];
  readonly status: 'passed' | 'failed' | 'skipped';
  readonly duration_ms: number;
  readonly steps: readonly StepResult[];
  readonly evidence?: EvidenceArtifacts;
  readonly llmAnalysis?: ValidatedErrorAnalysis;
}

export interface RunMetadata {
  readonly timestamp: string;
  readonly duration_ms: number;
  readonly projectName: string;
  readonly appUrl: string;
  readonly browser: string;
  readonly viewport: { width: number; height: number };
  readonly environment?: Record<string, string>;
}

export interface ReportSummary {
  readonly total: number;
  readonly passed: number;
  readonly failed: number;
  readonly skipped: number;
  readonly passRate: number;
}

export interface JSONReport {
  readonly version: '1.0';
  readonly metadata: RunMetadata;
  readonly summary: ReportSummary;
  readonly scenarios: readonly ScenarioResult[];
  readonly llmSummary?: RunSummaryOutput;
}

export interface JSONReportOptions {
  readonly outputDir: string;
  readonly filename?: string;
  readonly redact?: boolean;
  readonly redactPatterns?: readonly string[];
}

/**
 * Generate a JSON report from run results.
 */
export function generateJSONReport(
  metadata: RunMetadata,
  scenarios: readonly ScenarioResult[],
  llmSummary?: RunSummaryOutput,
  options?: { redact?: boolean; redactPatterns?: readonly string[] }
): JSONReport {
  const redactor = createRedactor({
    enabled: options?.redact ?? true,
    patterns: options?.redactPatterns ? [...options.redactPatterns] : undefined,
  });

  // Calculate summary
  const passed = scenarios.filter((s) => s.status === 'passed').length;
  const failed = scenarios.filter((s) => s.status === 'failed').length;
  const skipped = scenarios.filter((s) => s.status === 'skipped').length;
  const total = scenarios.length;
  const passRate = total > 0 ? (passed / total) * 100 : 0;

  const summary: ReportSummary = {
    total,
    passed,
    failed,
    skipped,
    passRate: Math.round(passRate * 100) / 100,
  };

  // Redact sensitive data
  const redactedMetadata: RunMetadata = {
    ...metadata,
    appUrl: redactor.redactUrl(metadata.appUrl),
    environment: metadata.environment
      ? redactor.redactObject(metadata.environment)
      : undefined,
  };

  const redactedScenarios = scenarios.map((scenario) => ({
    ...scenario,
    steps: scenario.steps.map((step) => ({
      ...step,
      url: step.url ? redactor.redactUrl(step.url) : undefined,
      error: step.error
        ? {
            ...step.error,
            message: redactor.redactString(step.error.message),
          }
        : undefined,
    })),
  }));

  return {
    version: '1.0',
    metadata: redactedMetadata,
    summary,
    scenarios: redactedScenarios,
    llmSummary,
  };
}

/**
 * Write JSON report to file.
 */
export async function writeJSONReport(
  report: JSONReport,
  options: JSONReportOptions
): Promise<Result<string, FlowProofError>> {
  const filename = options.filename ?? `flowproof-report-${Date.now()}.json`;
  const filepath = join(options.outputDir, filename);

  logger.debug({ filepath }, 'Writing JSON report');

  try {
    // Ensure directory exists
    await mkdir(dirname(filepath), { recursive: true });

    // Write report
    const json = JSON.stringify(report, null, 2);
    await writeFile(filepath, json, 'utf-8');

    logger.info(
      {
        filepath,
        size: json.length,
        scenarios: report.summary.total,
        passed: report.summary.passed,
        failed: report.summary.failed,
      },
      'JSON report written'
    );

    return ok(filepath);
  } catch (error) {
    logger.error({ error, filepath }, 'Failed to write JSON report');

    return err(
      createError(
        'UNKNOWN_ERROR',
        `Failed to write JSON report: ${error instanceof Error ? error.message : 'Unknown error'}`,
        { filepath },
        error instanceof Error ? error : undefined
      )
    );
  }
}

/**
 * Create a minimal JSON report for CI.
 */
export function createCIReport(report: JSONReport): object {
  return {
    status: report.summary.failed === 0 ? 'success' : 'failure',
    total: report.summary.total,
    passed: report.summary.passed,
    failed: report.summary.failed,
    skipped: report.summary.skipped,
    passRate: report.summary.passRate,
    duration_ms: report.metadata.duration_ms,
    timestamp: report.metadata.timestamp,
    failures: report.scenarios
      .filter((s) => s.status === 'failed')
      .map((s) => ({
        id: s.id,
        name: s.name,
        error: s.steps.find((st) => st.status === 'failed')?.error?.message,
      })),
  };
}
