/**
 * Test run summarizer service for FlowProof.
 * Uses Gemini to generate human-readable summaries of test runs.
 */

import { Result, ok, err } from '../utils/result.js';
import { logger } from '../utils/logger.js';
import type { LLMError } from '../types/llm.js';
import { GeminiClient } from './client.js';
import { RunSummaryOutputSchema, type RunSummaryOutput } from './schemas/run-summary.js';
import { buildRunSummaryPrompt, createRunSummaryInput } from './prompts/run-summary.js';
import { ConfidenceFilter } from './validators/confidence-filter.js';

export interface ScenarioSummary {
  readonly id: string;
  readonly name: string;
  readonly status: 'passed' | 'failed' | 'skipped';
  readonly duration_ms: number;
  readonly error?: {
    readonly code: string;
    readonly message: string;
    readonly category: string;
  };
  readonly stepCount: number;
  readonly failedStep?: {
    readonly name: string;
    readonly action: string;
  };
}

export interface RunSummaryInput {
  readonly projectName: string;
  readonly totalScenarios: number;
  readonly passed: number;
  readonly failed: number;
  readonly skipped: number;
  readonly totalDuration_ms: number;
  readonly scenarios: readonly ScenarioSummary[];
  readonly environment?: {
    readonly browser?: string;
    readonly viewport?: string;
    readonly appUrl?: string;
  };
}

export interface ValidatedRunSummary {
  readonly summary: RunSummaryOutput;
  readonly confidence: number;
  readonly confidenceLevel: 'high' | 'medium' | 'low' | 'rejected';
  readonly requiresHumanReview: boolean;
}

export interface SummarizerOptions {
  readonly client: GeminiClient;
  readonly thresholds?: {
    readonly suggestionMinimum?: number;
    readonly humanReviewThreshold?: number;
    readonly rejectionThreshold?: number;
  };
}

/**
 * Test run summarizer service.
 * Provides AI-powered summaries of test runs with quality safeguards.
 */
export class Summarizer {
  private readonly client: GeminiClient;
  private readonly confidenceFilter: ConfidenceFilter;

  constructor(options: SummarizerOptions) {
    this.client = options.client;
    this.confidenceFilter = new ConfidenceFilter(options.thresholds);
  }

  /**
   * Generate a summary of a test run.
   */
  async summarize(
    input: RunSummaryInput
  ): Promise<Result<ValidatedRunSummary, LLMError>> {
    logger.info(
      {
        projectName: input.projectName,
        total: input.totalScenarios,
        passed: input.passed,
        failed: input.failed,
      },
      'Starting run summary generation'
    );

    // Build failure details from scenarios
    const failures = input.scenarios
      .filter((s) => s.status === 'failed' && s.error)
      .map((s) => ({
        scenarioId: s.id,
        scenarioName: s.name,
        errorCode: s.error!.code,
        errorMessage: s.error!.message,
        stepName: s.failedStep?.name ?? 'Unknown step',
      }));

    // Build the prompt
    const promptInput = createRunSummaryInput({
      totalScenarios: input.totalScenarios,
      passedScenarios: input.passed,
      failedScenarios: input.failed,
      skippedScenarios: input.skipped,
      duration_ms: input.totalDuration_ms,
      failures,
    });

    const prompt = buildRunSummaryPrompt(promptInput);

    // Call LLM with structured output
    const llmResult = await this.client.generateStructured(
      prompt,
      RunSummaryOutputSchema
    );

    if (llmResult.isErr()) {
      logger.warn(
        { error: llmResult.error },
        'LLM run summary failed'
      );
      return llmResult;
    }

    const rawSummary = llmResult.value;

    // Apply confidence filtering
    const filterResult = this.confidenceFilter.filterRunSummary(rawSummary);

    if (filterResult.rejected) {
      logger.info(
        { reason: filterResult.reason },
        'Run summary rejected due to low confidence'
      );
      return err({
        code: 'LOW_CONFIDENCE' as const,
        message: filterResult.reason ?? 'Summary rejected due to low confidence',
        retryable: false,
      });
    }

    const summary = filterResult.data!;
    const confidenceLevel = this.confidenceFilter.getConfidenceLevel(
      summary.confidence
    );

    logger.info(
      {
        confidence: ConfidenceFilter.formatConfidence(summary.confidence),
        confidenceLevel,
        requiresHumanReview: filterResult.requiresHumanReview,
        keyFindingsCount: summary.keyFindings.length,
      },
      'Run summary generated'
    );

    return ok({
      summary,
      confidence: summary.confidence,
      confidenceLevel,
      requiresHumanReview: filterResult.requiresHumanReview,
    });
  }

  /**
   * Generate a simple summary without LLM (fallback).
   */
  generateBasicSummary(input: RunSummaryInput): RunSummaryOutput {
    const passRate = input.totalScenarios > 0
      ? (input.passed / input.totalScenarios) * 100
      : 0;

    const failedScenarios = input.scenarios.filter((s) => s.status === 'failed');

    const overview = `Test run completed: ${input.passed}/${input.totalScenarios} scenarios passed (${passRate.toFixed(0)}%). ${input.failed > 0 ? `${input.failed} failure(s) detected.` : 'All tests passed successfully.'}`;

    const keyFindings: string[] = failedScenarios
      .slice(0, 5)
      .map((s) => `${s.name} failed: ${s.error?.message ?? 'Unknown error'}`);

    const recommendations: string[] = input.failed > 0
      ? ['Review failed scenarios and address root causes before next deployment.']
      : [];

    const criticalIssues: string[] = failedScenarios
      .filter((s) => s.error?.category === 'SAFETY' || s.error?.category === 'AUTH')
      .slice(0, 3)
      .map((s) => `${s.name}: ${s.error?.message ?? 'Critical failure'}`);

    return {
      confidence: 1.0, // Deterministic, so full confidence
      overview,
      keyFindings,
      recommendations,
      criticalIssues,
    };
  }

  /**
   * Check if the summarizer is available (client configured).
   */
  async isAvailable(): Promise<boolean> {
    const result = await this.client.healthCheck();
    return result.isOk();
  }

  /**
   * Get current confidence thresholds.
   */
  getThresholds() {
    return this.confidenceFilter.getThresholds();
  }
}

/**
 * Create a summarizer instance.
 */
export function createSummarizer(
  apiKey: string,
  options?: {
    readonly model?: string;
    readonly thresholds?: SummarizerOptions['thresholds'];
  }
): Summarizer {
  const client = new GeminiClient(apiKey, { model: options?.model });
  return new Summarizer({ client, thresholds: options?.thresholds });
}

/**
 * Format duration for display.
 */
export function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
  const minutes = Math.floor(ms / 60000);
  const seconds = Math.floor((ms % 60000) / 1000);
  return `${minutes}m ${seconds}s`;
}
