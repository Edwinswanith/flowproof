/**
 * Wait action executor for FlowProof.
 */

import type { Page } from 'playwright';
import { Result, ok, err, tryCatchAsync } from '../../utils/result.js';
import { createError, type FlowProofError } from '../../types/errors.js';
import type { Step } from '../../scenario/schema.js';

// Extract wait step type (step with action='wait')
type WaitStep = Extract<Step, { action: 'wait' }>;

export interface WaitOptions {
  readonly page: Page;
  readonly step: WaitStep;
  readonly timeout_ms: number;
}

export interface WaitResult {
  readonly waitType: 'selector' | 'url' | 'duration';
  readonly duration_ms: number;
}

/**
 * Map element state to Playwright state.
 */
function mapState(
  state: 'visible' | 'hidden' | 'attached' | 'detached'
): 'visible' | 'hidden' | 'attached' | 'detached' {
  return state;
}

/**
 * Classify wait errors.
 */
function classifyWaitError(
  error: Error,
  waitType: 'selector' | 'url' | 'duration',
  details: Record<string, unknown>,
  timeout_ms: number,
  duration_ms: number
): FlowProofError {
  const message = error.message.toLowerCase();

  if (waitType === 'selector') {
    const selector = details['selector'] as string;

    if (message.includes('timeout')) {
      return createError(
        'SELECTOR_NOT_FOUND',
        `Wait for selector "${selector}" timed out after ${timeout_ms}ms`,
        { ...details, timeout_ms, duration_ms },
        error
      );
    }

    return createError(
      'SELECTOR_NOT_FOUND',
      `Wait for selector "${selector}" failed: ${error.message}`,
      { ...details, duration_ms },
      error
    );
  }

  if (waitType === 'url') {
    const url = details['url'] as string;

    if (message.includes('timeout')) {
      return createError(
        'NAVIGATION_TIMEOUT',
        `Wait for URL "${url}" timed out after ${timeout_ms}ms`,
        { ...details, timeout_ms, duration_ms },
        error
      );
    }

    return createError(
      'NAVIGATION_FAILED',
      `Wait for URL "${url}" failed: ${error.message}`,
      { ...details, duration_ms },
      error
    );
  }

  return createError(
    'TIMEOUT_EXCEEDED',
    `Wait failed: ${error.message}`,
    { ...details, duration_ms },
    error
  );
}

/**
 * Execute a wait action.
 */
export async function executeWait(
  options: WaitOptions
): Promise<Result<WaitResult, FlowProofError>> {
  const { page, step, timeout_ms } = options;

  const startTime = Date.now();

  if (step.for === 'selector') {
    const selector = step.selector!;
    const state = step.state ?? 'visible';

    const result = await tryCatchAsync(
      async () => {
        await page.waitForSelector(selector, {
          state: mapState(state),
          timeout: step.timeout_ms ?? timeout_ms,
        });

        return {
          waitType: 'selector' as const,
          duration_ms: Date.now() - startTime,
        };
      },
      (error) => {
        const duration_ms = Date.now() - startTime;

        if (error instanceof Error) {
          return classifyWaitError(
            error,
            'selector',
            { selector, state },
            step.timeout_ms ?? timeout_ms,
            duration_ms
          );
        }

        return createError(
          'SELECTOR_NOT_FOUND',
          `Wait for selector "${selector}" failed`,
          { selector, state, duration_ms }
        );
      }
    );

    return result;
  }

  if (step.for === 'url') {
    const url = step.url!;

    const result = await tryCatchAsync(
      async () => {
        await page.waitForURL(url, {
          timeout: step.timeout_ms ?? timeout_ms,
        });

        return {
          waitType: 'url' as const,
          duration_ms: Date.now() - startTime,
        };
      },
      (error) => {
        const duration_ms = Date.now() - startTime;

        if (error instanceof Error) {
          return classifyWaitError(
            error,
            'url',
            { url },
            step.timeout_ms ?? timeout_ms,
            duration_ms
          );
        }

        return createError(
          'NAVIGATION_FAILED',
          `Wait for URL "${url}" failed`,
          { url, duration_ms }
        );
      }
    );

    return result;
  }

  if (step.for === 'duration') {
    const duration_ms_wait = step.duration_ms!;

    await new Promise((resolve) => setTimeout(resolve, duration_ms_wait));

    return ok({
      waitType: 'duration' as const,
      duration_ms: Date.now() - startTime,
    });
  }

  return err(
    createError(
      'SCN_ACTION_INVALID',
      `Invalid wait type: ${(step as { for: string }).for}`,
      { step }
    )
  );
}
