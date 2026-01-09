/**
 * Goto action executor for FlowProof.
 */

import type { Page } from 'playwright';
import { Result, ok, err, tryCatchAsync } from '../../utils/result.js';
import { createError, type FlowProofError } from '../../types/errors.js';
import type { GotoStep } from '../../scenario/schema.js';
import { resolveUrl } from '../../safety/url-guard.js';

export interface GotoOptions {
  readonly page: Page;
  readonly step: GotoStep;
  readonly appUrl: string;
  readonly timeout_ms: number;
}

export interface GotoResult {
  readonly url: string;
  readonly status?: number;
  readonly duration_ms: number;
}

/**
 * Convert wait_until to Playwright's waitUntil option.
 */
function mapWaitUntil(
  waitUntil: 'load' | 'domcontentloaded' | 'networkidle'
): 'load' | 'domcontentloaded' | 'networkidle' {
  return waitUntil;
}

/**
 * Execute a goto action.
 */
export async function executeGoto(
  options: GotoOptions
): Promise<Result<GotoResult, FlowProofError>> {
  const { page, step, appUrl, timeout_ms } = options;

  // Resolve URL (handle relative URLs)
  const targetUrl = resolveUrl(step.url, appUrl);

  const startTime = Date.now();

  const result = await tryCatchAsync(
    async () => {
      const response = await page.goto(targetUrl, {
        timeout: step.timeout_ms ?? timeout_ms,
        waitUntil: mapWaitUntil(step.wait_until ?? 'load'),
      });

      return {
        url: targetUrl,
        status: response?.status(),
        duration_ms: Date.now() - startTime,
      };
    },
    (error) => {
      const duration_ms = Date.now() - startTime;

      if (error instanceof Error) {
        const message = error.message.toLowerCase();

        // Network errors
        if (message.includes('net::err_') || message.includes('network')) {
          return createError(
            'NAVIGATION_FAILED',
            `Navigation to ${targetUrl} failed: ${error.message}`,
            { url: targetUrl, duration_ms },
            error
          );
        }

        // Timeout
        if (message.includes('timeout')) {
          return createError(
            'NAVIGATION_TIMEOUT',
            `Navigation to ${targetUrl} timed out after ${timeout_ms}ms`,
            { url: targetUrl, timeout_ms, duration_ms },
            error
          );
        }

        return createError(
          'NAVIGATION_FAILED',
          `Navigation to ${targetUrl} failed: ${error.message}`,
          { url: targetUrl, duration_ms },
          error
        );
      }

      return createError(
        'NAVIGATION_FAILED',
        `Navigation to ${targetUrl} failed`,
        { url: targetUrl, duration_ms }
      );
    }
  );

  return result;
}
