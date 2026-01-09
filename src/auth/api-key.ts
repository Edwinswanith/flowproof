/**
 * API Key authentication strategy for FlowProof.
 * Injects API key into request headers.
 */

import { Result, ok, err } from '../utils/result.js';
import { createError, type FlowProofError } from '../types/errors.js';
import type { AuthConfig } from '../config/schema.js';
import { logger } from '../utils/logger.js';

export interface APIKeyAuthOptions {
  readonly config: AuthConfig;
  readonly role: string;
}

export interface APIKeyAuthResult {
  readonly authenticated: boolean;
  readonly role: string;
  readonly headerName: string;
  readonly headerValue: string;
  readonly duration_ms: number;
}

/**
 * Default header name for API key authentication.
 */
export const DEFAULT_API_KEY_HEADER = 'X-API-Key';

/**
 * Authenticate using API key strategy.
 * Extracts API key from role configuration and prepares headers.
 */
export function authenticateWithAPIKey(
  options: APIKeyAuthOptions
): Result<APIKeyAuthResult, FlowProofError> {
  const { config, role } = options;
  const startTime = Date.now();

  // For API key auth, the password field is used as the API key
  const credentials = config.roles[role];
  if (!credentials) {
    return err(
      createError('AUTH_FAILED', `Role '${role}' not found in auth configuration`, {
        role,
        availableRoles: Object.keys(config.roles),
      })
    );
  }

  // The password field contains the API key
  const apiKey = credentials.password;
  if (!apiKey) {
    return err(
      createError('AUTH_FAILED', `API key (password field) is empty for role '${role}'`, {
        role,
      })
    );
  }

  const duration_ms = Date.now() - startTime;

  logger.info(
    { role, headerName: DEFAULT_API_KEY_HEADER, keyLength: apiKey.length, duration_ms },
    'API key authentication prepared'
  );

  return ok({
    authenticated: true,
    role,
    headerName: DEFAULT_API_KEY_HEADER,
    headerValue: apiKey,
    duration_ms,
  });
}

/**
 * Create headers for API key authentication.
 */
export function createAPIKeyHeaders(
  apiKey: string,
  headerName: string = DEFAULT_API_KEY_HEADER
): Record<string, string> {
  return {
    [headerName]: apiKey,
  };
}
