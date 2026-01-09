/**
 * Click action executor for FlowProof.
 */

import type { Page } from 'playwright';
import { Result, ok, tryCatchAsync } from '../../utils/result.js';
import { createError, type FlowProofError } from '../../types/errors.js';
import type { ClickStep } from '../../scenario/schema.js';

export interface ClickOptions {
  readonly page: Page;
  readonly step: ClickStep;
  readonly timeout_ms: number;
}

export interface ClickResult {
  readonly selector: string;
  readonly duration_ms: number;
}

/**
 * Classify Playwright click errors.
 */
function classifyClickError(
  error: Error,
  selector: string,
  timeout_ms: number,
  duration_ms: number
): FlowProofError {
  const message = error.message.toLowerCase();

  // Strict mode violation (multiple elements)
  if (message.includes('strict mode violation') || message.includes('resolved to')) {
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
      `Element not found: ${selector} (waited ${timeout_ms}ms)`,
      { selector, timeout_ms, duration_ms },
      error
    );
  }

  // Element not visible
  if (message.includes('not visible') || message.includes('element is not visible')) {
    return createError(
      'ACTIONABILITY_NOT_VISIBLE',
      `Element "${selector}" is not visible`,
      { selector, duration_ms },
      error
    );
  }

  // Element disabled
  if (message.includes('disabled') || message.includes('not enabled')) {
    return createError(
      'ACTIONABILITY_NOT_ENABLED',
      `Element "${selector}" is disabled`,
      { selector, duration_ms },
      error
    );
  }

  // Element detached
  if (message.includes('detached') || message.includes('removed from document')) {
    return createError(
      'ACTIONABILITY_DETACHED',
      `Element "${selector}" was detached from DOM`,
      { selector, duration_ms },
      error
    );
  }

  // Element intercepted (overlapped)
  if (message.includes('intercept') || message.includes('other element')) {
    return createError(
      'ACTIONABILITY_INTERCEPTED',
      `Element "${selector}" is intercepted by another element`,
      { selector, duration_ms },
      error
    );
  }

  // Timeout
  if (message.includes('timeout')) {
    return createError(
      'TIMEOUT_EXCEEDED',
      `Click on "${selector}" timed out after ${timeout_ms}ms`,
      { selector, timeout_ms, duration_ms },
      error
    );
  }

  // Generic error
  return createError(
    'SELECTOR_NOT_FOUND',
    `Click on "${selector}" failed: ${error.message}`,
    { selector, duration_ms },
    error
  );
}

/**
 * Execute a click action.
 */
export async function executeClick(
  options: ClickOptions
): Promise<Result<ClickResult, FlowProofError>> {
  const { page, step, timeout_ms } = options;
  const { selector, force = false } = step;

  const startTime = Date.now();

  const result = await tryCatchAsync(
    async () => {
      await page.click(selector, {
        timeout: step.timeout_ms ?? timeout_ms,
        force,
      });

      return {
        selector,
        duration_ms: Date.now() - startTime,
      };
    },
    (error) => {
      const duration_ms = Date.now() - startTime;

      if (error instanceof Error) {
        return classifyClickError(error, selector, step.timeout_ms ?? timeout_ms, duration_ms);
      }

      return createError(
        'SELECTOR_NOT_FOUND',
        `Click on "${selector}" failed`,
        { selector, duration_ms }
      );
    }
  );

  return result;
}
