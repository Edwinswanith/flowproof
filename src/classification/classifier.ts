/**
 * Error classifier for FlowProof.
 * Classifies Playwright and other errors into FlowProof error codes.
 */

import {
  ErrorCodes,
  createError,
  type ErrorCode,
  type FlowProofError,
} from '../types/errors.js';
import { logger } from '../utils/logger.js';
import {
  type ErrorContext,
  type ClassificationRule,
  getBestMatchingRule,
  findMatchingRules,
} from './rules.js';
import {
  categoryToOutcome,
  type TestOutcome,
} from './codes.js';

export interface ClassificationResult {
  readonly error: FlowProofError;
  readonly matchedRule?: ClassificationRule;
  readonly confidence: number;
  readonly outcome: TestOutcome;
  readonly alternativeMatches: readonly ClassificationRule[];
}

export interface ClassifierOptions {
  readonly minConfidence?: number;
  readonly includeAlternatives?: boolean;
}

const DEFAULT_OPTIONS: Required<ClassifierOptions> = {
  minConfidence: 0.5,
  includeAlternatives: true,
};

/**
 * Classify a Playwright error into FlowProof error format.
 */
export function classifyPlaywrightError(
  error: Error,
  context: {
    action?: string;
    selector?: string;
    url?: string;
    status?: number;
  } = {}
): ClassificationResult {
  const errorContext: ErrorContext = {
    message: error.message,
    stack: error.stack,
    action: context.action,
    selector: context.selector,
    url: context.url,
    status: context.status,
    playwrightErrorType: error.name,
  };

  return classifyError(errorContext, error);
}

/**
 * Classify an error from context.
 */
export function classifyError(
  context: ErrorContext,
  originalError?: Error,
  options: ClassifierOptions = {}
): ClassificationResult {
  const opts = { ...DEFAULT_OPTIONS, ...options };

  // Find matching rules
  const allMatches = findMatchingRules(context);
  const bestMatch = allMatches[0];

  let errorCode: ErrorCode;
  let confidence: number;
  let matchedRule: ClassificationRule | undefined;

  if (bestMatch && bestMatch.confidence >= opts.minConfidence) {
    errorCode = bestMatch.errorCode;
    confidence = bestMatch.confidence;
    matchedRule = bestMatch;

    logger.debug(
      {
        rule: bestMatch.name,
        errorCode,
        confidence,
        matchCount: allMatches.length,
      },
      'Error classified by rule'
    );
  } else {
    // Fallback to UNKNOWN_ERROR
    errorCode = 'UNKNOWN_ERROR';
    confidence = 0.5;

    logger.debug(
      {
        message: context.message.slice(0, 100),
        action: context.action,
      },
      'Error could not be classified, using UNKNOWN_ERROR'
    );
  }

  // Create the FlowProof error
  const flowproofError = createError(
    errorCode,
    context.message,
    {
      action: context.action,
      selector: context.selector,
      url: context.url,
      status: context.status,
    },
    originalError
  );

  // Determine test outcome
  const outcome = categoryToOutcome(flowproofError.category);

  // Get alternative matches
  const alternativeMatches = opts.includeAlternatives
    ? allMatches.slice(1, 4) // Top 3 alternatives
    : [];

  return {
    error: flowproofError,
    matchedRule,
    confidence,
    outcome,
    alternativeMatches,
  };
}

/**
 * Classify multiple errors and return the highest priority one.
 */
export function classifyErrors(
  errors: readonly Error[],
  context: {
    action?: string;
    selector?: string;
    url?: string;
    status?: number;
  } = {}
): ClassificationResult | undefined {
  if (errors.length === 0) return undefined;

  const results = errors.map((error) =>
    classifyPlaywrightError(error, context)
  );

  // Sort by category priority (lower = higher priority)
  return results.sort((a, b) => {
    const priorityA = getCategoryPriority(a.error.category);
    const priorityB = getCategoryPriority(b.error.category);
    if (priorityA !== priorityB) return priorityA - priorityB;

    // If same priority, prefer higher confidence
    return b.confidence - a.confidence;
  })[0];
}

/**
 * Get category priority helper.
 */
function getCategoryPriority(category: string): number {
  const priorities: Record<string, number> = {
    SAFETY: 0,
    RESET: 1,
    AUTH: 2,
    NETWORK: 3,
    NAVIGATION: 4,
    SELECTOR: 5,
    ACTIONABILITY: 6,
    ASSERTION: 7,
    TIMEOUT: 8,
    VARIABLE: 9,
    CONFIG: 10,
    SCENARIO: 11,
    LLM: 12,
    UNKNOWN: 13,
  };
  return priorities[category] ?? 999;
}

/**
 * Create a FlowProof error from a known error code.
 */
export function createFlowProofError(
  code: ErrorCode,
  message: string,
  details?: Record<string, unknown>,
  originalError?: Error
): FlowProofError {
  return createError(code, message, details, originalError);
}

/**
 * Check if an error is a FlowProof error.
 */
export function isFlowProofError(error: unknown): error is FlowProofError {
  if (!error || typeof error !== 'object') return false;

  const obj = error as Record<string, unknown>;
  return (
    typeof obj['code'] === 'string' &&
    typeof obj['category'] === 'string' &&
    typeof obj['severity'] === 'string' &&
    typeof obj['message'] === 'string' &&
    typeof obj['suggestion'] === 'string' &&
    typeof obj['timestamp'] === 'string'
  );
}

/**
 * Format a FlowProof error for display.
 */
export function formatError(error: FlowProofError): string {
  return `[${error.code}] ${error.message}\n  Category: ${error.category}\n  Severity: ${error.severity}\n  Suggestion: ${error.suggestion}`;
}

/**
 * Get a brief summary of an error.
 */
export function summarizeError(error: FlowProofError): string {
  return `${error.code}: ${error.message.slice(0, 100)}${error.message.length > 100 ? '...' : ''}`;
}
