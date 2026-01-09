/**
 * Error analyzer service for FlowProof.
 * Uses Gemini to analyze test failures and provide actionable insights.
 */

import { Result, ok, err } from '../utils/result.js';
import { logger } from '../utils/logger.js';
import type { LLMError } from '../types/llm.js';
import type { FlowProofError } from '../types/errors.js';
import { GeminiClient } from './client.js';
import { ErrorAnalysisOutputSchema, type ErrorAnalysisOutput } from './schemas/error-analysis.js';
import { buildErrorAnalysisPrompt, createErrorAnalysisInput } from './prompts/error-analysis.js';
import { ReferenceChecker, type ErrorContext, type VerificationResult } from './validators/reference-checker.js';
import { ConfidenceFilter, type FilterResult } from './validators/confidence-filter.js';

export interface ErrorAnalysisInput {
  readonly error: FlowProofError;
  readonly action: string;
  readonly stepName: string;
  readonly selector?: string;
  readonly url?: string;
  readonly timeout_ms?: number;
  readonly pageUrl: string;
  readonly domSnapshot?: string;
  readonly consoleErrors?: readonly string[];
  readonly networkErrors?: readonly string[];
  readonly previousSteps?: ReadonlyArray<{
    readonly name: string;
    readonly action: string;
    readonly status: 'passed' | 'failed' | 'skipped';
  }>;
}

export interface ValidatedErrorAnalysis {
  readonly analysis: ErrorAnalysisOutput;
  readonly confidence: number;
  readonly confidenceLevel: 'high' | 'medium' | 'low' | 'rejected';
  readonly requiresHumanReview: boolean;
  readonly verificationIssues: readonly string[];
  readonly removedSuggestions?: number;
}

export interface ErrorAnalyzerOptions {
  readonly client: GeminiClient;
  readonly thresholds?: {
    readonly suggestionMinimum?: number;
    readonly humanReviewThreshold?: number;
    readonly rejectionThreshold?: number;
  };
}

/**
 * Error analyzer service.
 * Provides AI-powered analysis of test failures with anti-hallucination safeguards.
 */
export class ErrorAnalyzer {
  private readonly client: GeminiClient;
  private readonly referenceChecker: ReferenceChecker;
  private readonly confidenceFilter: ConfidenceFilter;

  constructor(options: ErrorAnalyzerOptions) {
    this.client = options.client;
    this.referenceChecker = new ReferenceChecker();
    this.confidenceFilter = new ConfidenceFilter(options.thresholds);
  }

  /**
   * Analyze a test failure and provide validated insights.
   */
  async analyze(
    input: ErrorAnalysisInput
  ): Promise<Result<ValidatedErrorAnalysis, LLMError>> {
    logger.info(
      {
        errorCode: input.error.code,
        action: input.action,
        stepName: input.stepName,
      },
      'Starting error analysis'
    );

    // Build the prompt
    const promptInput = createErrorAnalysisInput({
      errorCode: input.error.code,
      errorMessage: input.error.message,
      errorCategory: input.error.category,
      action: input.action,
      stepName: input.stepName,
      selector: input.selector,
      url: input.url,
      timeout_ms: input.timeout_ms,
      pageUrl: input.pageUrl,
      domSnapshot: input.domSnapshot,
      consoleErrors: input.consoleErrors ? [...input.consoleErrors] : undefined,
      networkErrors: input.networkErrors ? [...input.networkErrors] : undefined,
      previousSteps: input.previousSteps?.map((s) => ({
        name: s.name,
        action: s.action,
        status: s.status,
      })),
    });

    const prompt = buildErrorAnalysisPrompt(promptInput);

    // Call LLM with structured output
    const llmResult = await this.client.generateStructured(
      prompt,
      ErrorAnalysisOutputSchema
    );

    if (llmResult.isErr()) {
      logger.warn(
        { error: llmResult.error },
        'LLM error analysis failed'
      );
      return llmResult;
    }

    const rawAnalysis = llmResult.value;

    // Create error context for verification
    const errorContext = ReferenceChecker.createErrorContext({
      selector: input.selector,
      url: input.url,
      errorMessage: input.error.message,
    });

    // Verify references
    const verificationResult = this.referenceChecker.verifyErrorAnalysis(
      rawAnalysis,
      errorContext
    );

    if (!verificationResult.valid) {
      logger.debug(
        { issues: verificationResult.issues },
        'Reference verification found issues'
      );
    }

    // Apply confidence filtering
    const filterResult = this.confidenceFilter.filterErrorAnalysis(
      verificationResult.sanitizedData
    );

    if (filterResult.rejected) {
      logger.info(
        { reason: filterResult.reason },
        'Error analysis rejected due to low confidence'
      );
      return err({
        code: 'LOW_CONFIDENCE' as const,
        message: filterResult.reason ?? 'Analysis rejected due to low confidence',
        retryable: false,
      });
    }

    const analysis = filterResult.data!;
    const confidenceLevel = this.confidenceFilter.getConfidenceLevel(
      analysis.confidence
    );

    logger.info(
      {
        confidence: ConfidenceFilter.formatConfidence(analysis.confidence),
        confidenceLevel,
        requiresHumanReview: filterResult.requiresHumanReview,
        suggestionCount: analysis.suggestions.length,
        rootCauseCategory: analysis.rootCause.category,
      },
      'Error analysis completed'
    );

    return ok({
      analysis,
      confidence: analysis.confidence,
      confidenceLevel,
      requiresHumanReview: filterResult.requiresHumanReview,
      verificationIssues: verificationResult.issues.map(
        (i) => `${i.field}: ${i.issue}`
      ),
      removedSuggestions: filterResult.removedItems,
    });
  }

  /**
   * Check if the analyzer is available (client configured).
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
 * Create an error analyzer instance.
 */
export function createErrorAnalyzer(
  apiKey: string,
  options?: {
    readonly model?: string;
    readonly thresholds?: ErrorAnalyzerOptions['thresholds'];
  }
): ErrorAnalyzer {
  const client = new GeminiClient(apiKey, { model: options?.model });
  return new ErrorAnalyzer({ client, thresholds: options?.thresholds });
}
