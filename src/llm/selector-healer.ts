/**
 * Selector healer service for FlowProof.
 * Uses Gemini to suggest alternative selectors when elements are not found.
 */

import { Result, ok, err } from '../utils/result.js';
import { logger } from '../utils/logger.js';
import type { LLMError } from '../types/llm.js';
import { GeminiClient } from './client.js';
import { SelectorHintsOutputSchema, type SelectorHintsOutput, type LLMSelectorHintItem } from './schemas/selector-hints.js';
import { buildSelectorHintPrompt, createSelectorHintInput } from './prompts/selector-hints.js';
import { ReferenceChecker, type PageContext } from './validators/reference-checker.js';
import { ConfidenceFilter, sortByConfidence } from './validators/confidence-filter.js';

export interface SelectorHealerInput {
  readonly failedSelector: string;
  readonly originalIntent: string;
  readonly stepName: string;
  readonly domSnapshot: string;
  readonly pageUrl: string;
  readonly errorMessage?: string;
}

export interface ValidatedSelectorHints {
  readonly hints: readonly LLMSelectorHintItem[];
  readonly failedSelector: string;
  readonly confidence: number;
  readonly confidenceLevel: 'high' | 'medium' | 'low' | 'rejected';
  readonly requiresHumanReview: true; // Always true for selector changes
  readonly verificationIssues: readonly string[];
  readonly removedHints?: number;
}

export interface SelectorHealerOptions {
  readonly client: GeminiClient;
  readonly thresholds?: {
    readonly suggestionMinimum?: number;
    readonly humanReviewThreshold?: number;
    readonly rejectionThreshold?: number;
  };
}

/**
 * Selector healer service.
 * Provides AI-powered alternative selector suggestions with DOM verification.
 */
export class SelectorHealer {
  private readonly client: GeminiClient;
  private readonly referenceChecker: ReferenceChecker;
  private readonly confidenceFilter: ConfidenceFilter;

  constructor(options: SelectorHealerOptions) {
    this.client = options.client;
    this.referenceChecker = new ReferenceChecker();
    this.confidenceFilter = new ConfidenceFilter(options.thresholds);
  }

  /**
   * Suggest alternative selectors for a failed selector.
   */
  async suggestAlternatives(
    input: SelectorHealerInput
  ): Promise<Result<ValidatedSelectorHints, LLMError>> {
    logger.info(
      {
        failedSelector: input.failedSelector,
        stepName: input.stepName,
        domSnapshotSize: input.domSnapshot.length,
      },
      'Starting selector healing'
    );

    // Build the prompt
    const promptInput = createSelectorHintInput({
      failedSelector: input.failedSelector,
      intent: input.originalIntent,
      stepName: input.stepName,
      stepAction: 'click', // Default action for selector healing context
      pageUrl: input.pageUrl,
      domSnapshot: input.domSnapshot,
    });

    const prompt = buildSelectorHintPrompt(promptInput);

    // Call LLM with structured output
    const llmResult = await this.client.generateStructured(
      prompt,
      SelectorHintsOutputSchema
    );

    if (llmResult.isErr()) {
      logger.warn(
        { error: llmResult.error },
        'LLM selector hints failed'
      );
      return llmResult;
    }

    const rawHints = llmResult.value;

    // Create page context for verification
    const pageContext = ReferenceChecker.createPageContext(input.domSnapshot);

    // Verify each selector exists in DOM
    const verificationResult = this.referenceChecker.verifySelectorHints(
      rawHints,
      pageContext
    );

    if (!verificationResult.valid) {
      logger.debug(
        { issues: verificationResult.issues },
        'Selector verification found issues'
      );
    }

    // Apply confidence filtering
    const filterResult = this.confidenceFilter.filterSelectorHints(
      verificationResult.sanitizedData
    );

    if (filterResult.rejected) {
      logger.info(
        { reason: filterResult.reason },
        'Selector hints rejected due to low confidence'
      );
      return err({
        code: 'LOW_CONFIDENCE' as const,
        message: filterResult.reason ?? 'No valid selector hints available',
        retryable: false,
      });
    }

    const hints = filterResult.data!;

    // Sort by confidence (highest first)
    const sortedHints = sortByConfidence(hints.hints);

    // Calculate overall confidence (average of remaining hints)
    const avgConfidence = sortedHints.length > 0
      ? sortedHints.reduce((sum, h) => sum + h.confidence, 0) / sortedHints.length
      : 0;

    const confidenceLevel = this.confidenceFilter.getConfidenceLevel(avgConfidence);

    logger.info(
      {
        hintCount: sortedHints.length,
        confidence: ConfidenceFilter.formatConfidence(avgConfidence),
        confidenceLevel,
        topHint: sortedHints[0]?.selector,
      },
      'Selector healing completed'
    );

    return ok({
      hints: sortedHints,
      failedSelector: input.failedSelector,
      confidence: avgConfidence,
      confidenceLevel,
      requiresHumanReview: true, // Always require review for selector changes
      verificationIssues: verificationResult.issues.map(
        (i) => `${i.field}: ${i.issue}`
      ),
      removedHints: filterResult.removedItems,
    });
  }

  /**
   * Verify a single selector exists in a DOM snapshot.
   */
  verifySelector(selector: string, domSnapshot: string): boolean {
    const pageContext = ReferenceChecker.createPageContext(domSnapshot);
    const testHints: SelectorHintsOutput = {
      hints: [{
        selector,
        confidence: 1.0,
        explanation: 'Test',
        selectorType: 'css',
      }],
      originalSelector: selector,
      pageContext: 'Test verification',
    };

    const result = this.referenceChecker.verifySelectorHints(
      testHints,
      pageContext
    );

    return result.sanitizedData.hints.length > 0;
  }

  /**
   * Check if the healer is available (client configured).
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
 * Create a selector healer instance.
 */
export function createSelectorHealer(
  apiKey: string,
  options?: {
    readonly model?: string;
    readonly thresholds?: SelectorHealerOptions['thresholds'];
  }
): SelectorHealer {
  const client = new GeminiClient(apiKey, { model: options?.model });
  return new SelectorHealer({ client, thresholds: options?.thresholds });
}
