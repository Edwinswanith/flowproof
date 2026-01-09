/**
 * API call action executor for FlowProof.
 */

import type { Page, BrowserContext } from 'playwright';
import { Result, ok, err, tryCatchAsync } from '../../utils/result.js';
import { createError, type FlowProofError } from '../../types/errors.js';
import type { ApiCallStep } from '../../scenario/schema.js';
import { resolveUrl } from '../../safety/url-guard.js';

export interface ApiCallOptions {
  readonly page: Page;
  readonly context: BrowserContext;
  readonly step: ApiCallStep;
  readonly appUrl: string;
  readonly timeout_ms: number;
  readonly resolvedBody?: unknown;
  readonly authHeaders?: Record<string, string>;
}

export interface ApiCallResult {
  readonly url: string;
  readonly method: string;
  readonly status: number;
  readonly responseBody: unknown;
  readonly duration_ms: number;
}

/**
 * Execute an API call action.
 */
export async function executeApiCall(
  options: ApiCallOptions
): Promise<Result<ApiCallResult, FlowProofError>> {
  const { page, step, appUrl, timeout_ms, resolvedBody, authHeaders } = options;
  const { method = 'GET', url, headers = {}, expect_status } = step;

  // Resolve URL
  const targetUrl = resolveUrl(url, appUrl);

  const startTime = Date.now();

  const result = await tryCatchAsync(
    async () => {
      // Merge headers
      const allHeaders: Record<string, string> = {
        ...authHeaders,
        ...headers,
      };

      // If body is provided and Content-Type not set, default to JSON
      if (resolvedBody && !allHeaders['Content-Type']) {
        allHeaders['Content-Type'] = 'application/json';
      }

      // Use page.request for API calls (inherits cookies from browser context)
      const response = await page.request.fetch(targetUrl, {
        method,
        headers: allHeaders,
        data: resolvedBody,
        timeout: step.timeout_ms ?? timeout_ms,
      });

      const status = response.status();
      let responseBody: unknown;

      try {
        responseBody = await response.json();
      } catch {
        // If not JSON, get as text
        responseBody = await response.text();
      }

      const duration_ms = Date.now() - startTime;

      // Check expected status
      if (expect_status !== undefined && status !== expect_status) {
        throw new StatusMismatchError(
          `Expected status ${expect_status}, got ${status}`,
          expect_status,
          status,
          responseBody
        );
      }

      return {
        url: targetUrl,
        method,
        status,
        responseBody,
        duration_ms,
      };
    },
    (error) => {
      const duration_ms = Date.now() - startTime;

      if (error instanceof StatusMismatchError) {
        return createError(
          'API_STATUS_MISMATCH',
          error.message,
          {
            url: targetUrl,
            method,
            expectedStatus: error.expectedStatus,
            actualStatus: error.actualStatus,
            responseBody: error.responseBody,
            duration_ms,
          }
        );
      }

      if (error instanceof Error) {
        const message = error.message.toLowerCase();

        if (message.includes('timeout')) {
          return createError(
            'NETWORK_TIMEOUT',
            `API call to ${targetUrl} timed out after ${timeout_ms}ms`,
            { url: targetUrl, method, timeout_ms, duration_ms },
            error
          );
        }

        if (message.includes('network') || message.includes('fetch')) {
          return createError(
            'NETWORK_ERROR',
            `API call to ${targetUrl} failed: ${error.message}`,
            { url: targetUrl, method, duration_ms },
            error
          );
        }

        return createError(
          'NETWORK_ERROR',
          `API call failed: ${error.message}`,
          { url: targetUrl, method, duration_ms },
          error
        );
      }

      return createError(
        'NETWORK_ERROR',
        `API call to ${targetUrl} failed`,
        { url: targetUrl, method, duration_ms }
      );
    }
  );

  return result;
}

/**
 * Custom error for status mismatches.
 */
class StatusMismatchError extends Error {
  constructor(
    message: string,
    readonly expectedStatus: number,
    readonly actualStatus: number,
    readonly responseBody: unknown
  ) {
    super(message);
    this.name = 'StatusMismatchError';
  }
}

/**
 * Helper to build auth headers based on auth strategy.
 */
export function buildAuthHeaders(
  strategy: 'jwt' | 'api_key' | 'session_cookie' | 'none',
  token?: string,
  headerName?: string
): Record<string, string> {
  switch (strategy) {
    case 'jwt':
      if (token) {
        return { Authorization: `Bearer ${token}` };
      }
      return {};

    case 'api_key':
      if (token && headerName) {
        return { [headerName]: token };
      }
      if (token) {
        return { 'X-API-Key': token };
      }
      return {};

    case 'session_cookie':
    case 'none':
      // Cookies are handled by browser context
      return {};
  }
}
