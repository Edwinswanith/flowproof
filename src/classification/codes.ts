/**
 * Error code utilities and classifications for FlowProof.
 * Re-exports from types/errors.ts with additional classification helpers.
 */

export {
  ErrorCodes,
  CategoryPriority,
  createError,
  type ErrorCode,
  type ErrorCategory,
  type ErrorSeverity,
  type ErrorCodeDefinition,
  type FlowProofError,
} from '../types/errors.js';

import { CategoryPriority, type ErrorCategory, type ErrorSeverity } from '../types/errors.js';

/**
 * Test outcome classification.
 */
export type TestOutcome =
  | 'PASSED'
  | 'FAILED_TEST_BUG'
  | 'FAILED_APP_BUG'
  | 'FAILED_ENVIRONMENT'
  | 'BLOCKED'
  | 'SKIPPED';

/**
 * Map error category to likely test outcome.
 */
export function categoryToOutcome(category: ErrorCategory): TestOutcome {
  switch (category) {
    case 'CONFIG':
    case 'SCENARIO':
    case 'VARIABLE':
      return 'FAILED_TEST_BUG';

    case 'SAFETY':
      return 'BLOCKED';

    case 'RESET':
    case 'AUTH':
    case 'NETWORK':
      return 'FAILED_ENVIRONMENT';

    case 'NAVIGATION':
    case 'SELECTOR':
    case 'ACTIONABILITY':
    case 'ASSERTION':
    case 'TIMEOUT':
      // Could be either test bug or app bug - needs analysis
      return 'FAILED_APP_BUG';

    case 'LLM':
      // LLM errors are non-fatal, shouldn't cause test failure
      return 'PASSED';

    case 'UNKNOWN':
    default:
      return 'FAILED_ENVIRONMENT';
  }
}

/**
 * Check if error category indicates environment issue.
 */
export function isEnvironmentError(category: ErrorCategory): boolean {
  return category === 'RESET' || category === 'AUTH' || category === 'NETWORK';
}

/**
 * Check if error category indicates test bug.
 */
export function isTestBug(category: ErrorCategory): boolean {
  return category === 'CONFIG' || category === 'SCENARIO' || category === 'VARIABLE';
}

/**
 * Check if error is retryable.
 */
export function isRetryable(category: ErrorCategory, severity: ErrorSeverity): boolean {
  // FATAL errors are never retryable
  if (severity === 'FATAL') return false;

  // Environment errors might be transient
  if (isEnvironmentError(category)) return true;

  // Timeout errors might be transient
  if (category === 'TIMEOUT') return true;

  return false;
}

/**
 * Get priority for error category (lower = higher priority).
 */
export function getCategoryPriority(category: ErrorCategory): number {
  return CategoryPriority[category] ?? 999;
}

/**
 * Compare two categories by priority.
 * Returns negative if a has higher priority, positive if b has higher priority.
 */
export function compareCategoryPriority(
  a: ErrorCategory,
  b: ErrorCategory
): number {
  return getCategoryPriority(a) - getCategoryPriority(b);
}

/**
 * Get the highest priority category from a list.
 */
export function getHighestPriorityCategory(
  categories: readonly ErrorCategory[]
): ErrorCategory | undefined {
  if (categories.length === 0) return undefined;

  return categories.reduce((highest, current) =>
    getCategoryPriority(current) < getCategoryPriority(highest) ? current : highest
  );
}
