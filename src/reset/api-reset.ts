/**
 * API reset strategy for FlowProof.
 * Calls an HTTP endpoint to reset application state.
 */

import { Result, ok, err } from '../utils/result.js';
import { createError, type FlowProofError } from '../types/errors.js';
import type { ResetConfig } from '../config/schema.js';
import { logger } from '../utils/logger.js';

export interface APIResetOptions {
  readonly config: ResetConfig;
  readonly appUrl: string;
  readonly additionalHeaders?: Record<string, string>;
}

export interface APIResetResult {
  readonly success: boolean;
  readonly url: string;
  readonly method: string;
  readonly status: number;
  readonly responseBody?: unknown;
  readonly duration_ms: number;
}

/**
 * Execute API reset request.
 */
export async function executeAPIReset(
  options: APIResetOptions
): Promise<Result<APIResetResult, FlowProofError>> {
  const { config, appUrl, additionalHeaders } = options;
  const startTime = Date.now();

  // Validate API reset config exists
  if (!config.api) {
    return err(
      createError('RST_API_FAIL', 'API configuration is required for api_reset strategy', {
        strategy: config.strategy,
      })
    );
  }

  const apiConfig = config.api;

  // Resolve full URL
  const resetUrl = apiConfig.url.startsWith('http')
    ? apiConfig.url
    : `${appUrl.replace(/\/$/, '')}${apiConfig.url.startsWith('/') ? '' : '/'}${apiConfig.url}`;

  logger.info(
    { url: resetUrl, method: apiConfig.method },
    'Starting API reset'
  );

  try {
    // Build request headers
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...apiConfig.headers,
      ...additionalHeaders,
    };

    // Create abort controller for timeout
    const controller = new AbortController();
    const timeoutId = setTimeout(() => {
      controller.abort();
    }, apiConfig.timeout_ms);

    // Make request using native fetch
    const response = await fetch(resetUrl, {
      method: apiConfig.method,
      headers,
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    const duration_ms = Date.now() - startTime;

    // Parse response body if possible
    let responseBody: unknown;
    const contentType = response.headers.get('content-type');
    if (contentType?.includes('application/json')) {
      try {
        responseBody = await response.json();
      } catch {
        // Ignore JSON parse errors
      }
    }

    // Check for success status
    if (!response.ok) {
      logger.error(
        {
          url: resetUrl,
          method: apiConfig.method,
          status: response.status,
          duration_ms,
        },
        'API reset returned error status'
      );

      let errorMessage = `API reset returned status ${response.status}`;
      if (
        responseBody &&
        typeof responseBody === 'object' &&
        'message' in responseBody
      ) {
        errorMessage = `${errorMessage}: ${(responseBody as { message: string }).message}`;
      }

      return err(
        createError('RST_API_FAIL', errorMessage, {
          url: resetUrl,
          method: apiConfig.method,
          status: response.status,
          responseBody,
        })
      );
    }

    logger.info(
      {
        url: resetUrl,
        method: apiConfig.method,
        status: response.status,
        duration_ms,
      },
      'API reset completed successfully'
    );

    return ok({
      success: true,
      url: resetUrl,
      method: apiConfig.method,
      status: response.status,
      responseBody,
      duration_ms,
    });
  } catch (error) {
    const duration_ms = Date.now() - startTime;

    // Handle abort error (timeout)
    if (error instanceof Error && error.name === 'AbortError') {
      logger.error(
        {
          url: resetUrl,
          method: apiConfig.method,
          timeout_ms: apiConfig.timeout_ms,
          duration_ms,
        },
        'API reset timed out'
      );

      return err(
        createError(
          'RST_API_FAIL',
          `API reset timed out after ${apiConfig.timeout_ms}ms`,
          {
            url: resetUrl,
            method: apiConfig.method,
            timeout_ms: apiConfig.timeout_ms,
          }
        )
      );
    }

    // Handle other errors
    logger.error(
      {
        error,
        url: resetUrl,
        method: apiConfig.method,
        duration_ms,
      },
      'API reset failed'
    );

    return err(
      createError(
        'RST_API_FAIL',
        `API reset failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
        {
          url: resetUrl,
          method: apiConfig.method,
        }
      )
    );
  }
}
