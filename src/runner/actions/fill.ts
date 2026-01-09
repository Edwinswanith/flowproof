/**
 * Fill action executor for FlowProof.
 */

import type { Page } from 'playwright';
import { Result, tryCatchAsync } from '../../utils/result.js';
import { createError, type FlowProofError } from '../../types/errors.js';
import type { FillStep } from '../../scenario/schema.js';

export interface FillOptions {
  readonly page: Page;
  readonly step: FillStep;
  readonly timeout_ms: number;
  readonly resolvedValue: string;
}

export interface FillResult {
  readonly selector: string;
  readonly value: string;
  readonly duration_ms: number;
}

/**
 * Classify Playwright fill errors.
 */
function classifyFillError(
  error: Error,
  selector: string,
  timeout_ms: number,
  duration_ms: number
): FlowProofError {
  const message = error.message.toLowerCase();

  // Strict mode violation
  if (message.includes('strict mode violation')) {
    return createError(
      'SELECTOR_AMBIGUOUS',
      `Selector "${selector}" matches multiple elements`,
      { selector, duration_ms },
      error
    );
  }

  // Element not found
  if (message.includes('waiting for selector') && message.includes('timeout')) {
    return createError(
      'SELECTOR_NOT_FOUND',
      `Element not found: ${selector}`,
      { selector, timeout_ms, duration_ms },
      error
    );
  }

  // Not an input element
  if (message.includes('not an input') || message.includes('cannot fill')) {
    return createError(
      'SELECTOR_INVALID',
      `Element "${selector}" is not a fillable input`,
      { selector, duration_ms },
      error
    );
  }

  // Element not visible
  if (message.includes('not visible')) {
    return createError(
      'ACTIONABILITY_NOT_VISIBLE',
      `Element "${selector}" is not visible`,
      { selector, duration_ms },
      error
    );
  }

  // Element disabled
  if (message.includes('disabled')) {
    return createError(
      'ACTIONABILITY_NOT_ENABLED',
      `Element "${selector}" is disabled`,
      { selector, duration_ms },
      error
    );
  }

  // Timeout
  if (message.includes('timeout')) {
    return createError(
      'TIMEOUT_EXCEEDED',
      `Fill on "${selector}" timed out after ${timeout_ms}ms`,
      { selector, timeout_ms, duration_ms },
      error
    );
  }

  // Generic error
  return createError(
    'SELECTOR_NOT_FOUND',
    `Fill on "${selector}" failed: ${error.message}`,
    { selector, duration_ms },
    error
  );
}

/**
 * Execute a fill action.
 */
export async function executeFill(
  options: FillOptions
): Promise<Result<FillResult, FlowProofError>> {
  const { page, step, timeout_ms, resolvedValue } = options;
  const { selector, clear_first = true } = step;

  const startTime = Date.now();

  const result = await tryCatchAsync(
    async () => {
      // Clear field first if requested
      if (clear_first) {
        await page.fill(selector, '', {
          timeout: step.timeout_ms ?? timeout_ms,
        });
      }

      // Fill with value
      await page.fill(selector, resolvedValue, {
        timeout: step.timeout_ms ?? timeout_ms,
      });

      return {
        selector,
        value: resolvedValue,
        duration_ms: Date.now() - startTime,
      };
    },
    (error) => {
      const duration_ms = Date.now() - startTime;

      if (error instanceof Error) {
        return classifyFillError(error, selector, step.timeout_ms ?? timeout_ms, duration_ms);
      }

      return createError(
        'SELECTOR_NOT_FOUND',
        `Fill on "${selector}" failed`,
        { selector, duration_ms }
      );
    }
  );

  return result;
}
