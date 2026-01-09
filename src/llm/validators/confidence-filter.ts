/**
 * Confidence filtering for LLM outputs.
 * Filters and flags outputs based on confidence thresholds.
 */

import type { ConfidenceThresholds, DEFAULT_CONFIDENCE_THRESHOLDS } from '../../types/llm.js';
import type { ErrorAnalysisOutput, LLMSuggestionItem } from '../schemas/error-analysis.js';
import type { SelectorHintsOutput, LLMSelectorHintItem } from '../schemas/selector-hints.js';
import type { RunSummaryOutput } from '../schemas/run-summary.js';

export interface FilterResult<T> {
  readonly rejected: boolean;
  readonly reason?: string;
  readonly data?: T;
  readonly requiresHumanReview: boolean;
  readonly removedItems?: number;
}

/**
 * Default confidence thresholds.
 */
export const CONFIDENCE_THRESHOLDS: ConfidenceThresholds = {
  // Only show suggestions above this threshold
  suggestionMinimum: 0.7,
  // Flag for human review below this
  humanReviewThreshold: 0.5,
  // Completely reject below this
  rejectionThreshold: 0.3,
};

/**
 * Confidence filter for LLM outputs.
 */
export class ConfidenceFilter {
  private readonly thresholds: ConfidenceThresholds;

  constructor(thresholds?: Partial<ConfidenceThresholds>) {
    this.thresholds = {
      ...CONFIDENCE_THRESHOLDS,
      ...thresholds,
    };
  }

  /**
   * Filter error analysis output.
   */
  filterErrorAnalysis(
    analysis: ErrorAnalysisOutput
  ): FilterResult<ErrorAnalysisOutput> {
    // Reject entirely if overall confidence too low
    if (analysis.confidence < this.thresholds.rejectionThreshold) {
      return {
        rejected: true,
        reason: `Overall confidence ${(analysis.confidence * 100).toFixed(0)}% is below rejection threshold ${(this.thresholds.rejectionThreshold * 100).toFixed(0)}%`,
        requiresHumanReview: false,
      };
    }

    // Filter out low-confidence suggestions
    const filteredSuggestions = analysis.suggestions.filter(
      (s) => s.confidence >= this.thresholds.suggestionMinimum
    );

    const removedCount = analysis.suggestions.length - filteredSuggestions.length;

    // Flag for human review if needed
    const requiresReview =
      analysis.requiresHumanReview ||
      analysis.confidence < this.thresholds.humanReviewThreshold;

    return {
      rejected: false,
      data: {
        ...analysis,
        suggestions: filteredSuggestions,
        requiresHumanReview: requiresReview,
      },
      requiresHumanReview: requiresReview,
      removedItems: removedCount > 0 ? removedCount : undefined,
    };
  }

  /**
   * Filter selector hints output.
   */
  filterSelectorHints(
    hints: SelectorHintsOutput
  ): FilterResult<SelectorHintsOutput> {
    // Filter out low-confidence hints
    const filteredHints = hints.hints.filter(
      (h) => h.confidence >= this.thresholds.suggestionMinimum
    );

    // If all hints were filtered out, reject
    if (filteredHints.length === 0 && hints.hints.length > 0) {
      return {
        rejected: true,
        reason: `All ${hints.hints.length} selector hints were below confidence threshold ${(this.thresholds.suggestionMinimum * 100).toFixed(0)}%`,
        requiresHumanReview: false,
      };
    }

    const removedCount = hints.hints.length - filteredHints.length;

    // Selector hints always require human review
    return {
      rejected: false,
      data: {
        ...hints,
        hints: filteredHints,
      },
      requiresHumanReview: true, // Always require review for selector changes
      removedItems: removedCount > 0 ? removedCount : undefined,
    };
  }

  /**
   * Filter run summary output.
   */
  filterRunSummary(
    summary: RunSummaryOutput
  ): FilterResult<RunSummaryOutput> {
    // Reject if confidence too low
    if (summary.confidence < this.thresholds.rejectionThreshold) {
      return {
        rejected: true,
        reason: `Summary confidence ${(summary.confidence * 100).toFixed(0)}% is below rejection threshold`,
        requiresHumanReview: false,
      };
    }

    // Flag for human review if confidence is low-ish
    const requiresReview = summary.confidence < this.thresholds.humanReviewThreshold;

    return {
      rejected: false,
      data: summary,
      requiresHumanReview: requiresReview,
    };
  }

  /**
   * Get the current thresholds.
   */
  getThresholds(): ConfidenceThresholds {
    return { ...this.thresholds };
  }

  /**
   * Check if a confidence value would pass the suggestion filter.
   */
  wouldPassSuggestionFilter(confidence: number): boolean {
    return confidence >= this.thresholds.suggestionMinimum;
  }

  /**
   * Check if a confidence value would be rejected.
   */
  wouldBeRejected(confidence: number): boolean {
    return confidence < this.thresholds.rejectionThreshold;
  }

  /**
   * Check if a confidence value would require human review.
   */
  wouldRequireReview(confidence: number): boolean {
    return confidence < this.thresholds.humanReviewThreshold;
  }

  /**
   * Format confidence as percentage string.
   */
  static formatConfidence(confidence: number): string {
    return `${(confidence * 100).toFixed(0)}%`;
  }

  /**
   * Get confidence level label.
   */
  getConfidenceLevel(confidence: number): 'high' | 'medium' | 'low' | 'rejected' {
    if (confidence >= this.thresholds.suggestionMinimum) return 'high';
    if (confidence >= this.thresholds.humanReviewThreshold) return 'medium';
    if (confidence >= this.thresholds.rejectionThreshold) return 'low';
    return 'rejected';
  }
}

/**
 * Sort suggestions by confidence (highest first).
 */
export function sortByConfidence<T extends { confidence: number }>(
  items: readonly T[]
): T[] {
  return [...items].sort((a, b) => b.confidence - a.confidence);
}

/**
 * Get the highest confidence item.
 */
export function getHighestConfidence<T extends { confidence: number }>(
  items: readonly T[]
): T | undefined {
  if (items.length === 0) return undefined;
  return items.reduce((best, current) =>
    current.confidence > best.confidence ? current : best
  );
}
