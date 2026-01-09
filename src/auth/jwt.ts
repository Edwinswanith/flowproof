/**
 * JWT authentication strategy for FlowProof.
 * Acquires JWT tokens via API and injects them into requests.
 */

import type { Page, BrowserContext } from 'playwright';
import { Result, ok, err } from '../utils/result.js';
import { createError, type FlowProofError } from '../types/errors.js';
import type { AuthConfig } from '../config/schema.js';
import { logger } from '../utils/logger.js';

export interface JWTAuthOptions {
  readonly page: Page;
  readonly context: BrowserContext;
  readonly config: AuthConfig;
  readonly role: string;
  readonly appUrl: string;
  readonly timeout_ms: number;
}

export interface JWTAuthResult {
  readonly authenticated: boolean;
  readonly role: string;
  readonly token: string;
  readonly tokenType: 'Bearer';
  readonly expiresAt?: number;
  readonly duration_ms: number;
}

/**
 * Authenticate using JWT strategy.
 * Makes API request to obtain token and stores it for injection.
 */
export async function authenticateWithJWT(
  options: JWTAuthOptions
): Promise<Result<JWTAuthResult, FlowProofError>> {
  const { page, config, role, appUrl, timeout_ms } = options;
  const startTime = Date.now();

  // Validate role exists
  const credentials = config.roles[role];
  if (!credentials) {
    return err(
      createError('AUTH_FAILED', `Role '${role}' not found in auth configuration`, {
        role,
        availableRoles: Object.keys(config.roles),
      })
    );
  }

  // Validate login config exists
  if (!config.login) {
    return err(
      createError('AUTH_FAILED', 'Login configuration is required for jwt strategy', {
        strategy: config.strategy,
      })
    );
  }

  const loginConfig = config.login;
  const loginUrl = loginConfig.url.startsWith('http')
    ? loginConfig.url
    : `${appUrl.replace(/\/$/, '')}${loginConfig.url.startsWith('/') ? '' : '/'}${loginConfig.url}`;

  logger.info({ role, url: loginUrl }, 'Starting JWT authentication');

  try {
    // Make API request to get JWT token
    logger.debug({ url: loginUrl }, 'Sending JWT login request');

    const response = await page.request.post(loginUrl, {
      data: {
        email: credentials.email,
        password: credentials.password,
      },
      timeout: timeout_ms,
    });

    if (!response.ok()) {
      let errorMessage = `JWT login API returned status ${response.status()}`;
      try {
        const body = await response.json();
        if (body && typeof body === 'object' && 'message' in body) {
          errorMessage = `${errorMessage}: ${body.message}`;
        }
      } catch {
        // Ignore JSON parse errors
      }

      return err(
        createError('AUTH_FAILED', errorMessage, {
          url: loginUrl,
          status: response.status(),
          role,
        })
      );
    }

    // Parse response to extract token
    let responseBody: unknown;
    try {
      responseBody = await response.json();
    } catch {
      return err(
        createError('AUTH_FAILED', 'JWT login response is not valid JSON', {
          url: loginUrl,
          role,
        })
      );
    }

    // Extract token from response (common patterns)
    const token = extractToken(responseBody);
    if (!token) {
      return err(
        createError(
          'AUTH_FAILED',
          'Could not extract JWT token from response. Expected token, access_token, or accessToken field.',
          {
            url: loginUrl,
            role,
            responseKeys:
              responseBody && typeof responseBody === 'object'
                ? Object.keys(responseBody)
                : [],
          }
        )
      );
    }

    // Extract expiration if available
    const expiresAt = extractExpiration(responseBody);

    const duration_ms = Date.now() - startTime;

    logger.info(
      { role, tokenLength: token.length, hasExpiration: !!expiresAt, duration_ms },
      'JWT authentication successful'
    );

    return ok({
      authenticated: true,
      role,
      token,
      tokenType: 'Bearer',
      expiresAt,
      duration_ms,
    });
  } catch (error) {
    const duration_ms = Date.now() - startTime;
    logger.error({ error, role, duration_ms }, 'JWT authentication failed');

    return err(
      createError(
        'AUTH_FAILED',
        `JWT authentication failed for role '${role}': ${error instanceof Error ? error.message : 'Unknown error'}`,
        {
          role,
          duration_ms,
        }
      )
    );
  }
}

/**
 * Extract JWT token from response body.
 * Supports common response structures.
 */
function extractToken(body: unknown): string | null {
  if (!body || typeof body !== 'object') {
    return null;
  }

  const obj = body as Record<string, unknown>;

  // Direct token fields
  if (typeof obj['token'] === 'string') {
    return obj['token'];
  }
  if (typeof obj['access_token'] === 'string') {
    return obj['access_token'];
  }
  if (typeof obj['accessToken'] === 'string') {
    return obj['accessToken'];
  }

  // Nested in data object
  if (obj['data'] && typeof obj['data'] === 'object') {
    const data = obj['data'] as Record<string, unknown>;
    if (typeof data['token'] === 'string') {
      return data['token'];
    }
    if (typeof data['access_token'] === 'string') {
      return data['access_token'];
    }
    if (typeof data['accessToken'] === 'string') {
      return data['accessToken'];
    }
  }

  return null;
}

/**
 * Extract token expiration from response body.
 * Returns Unix timestamp if found.
 */
function extractExpiration(body: unknown): number | undefined {
  if (!body || typeof body !== 'object') {
    return undefined;
  }

  const obj = body as Record<string, unknown>;

  // Direct expiration fields
  if (typeof obj['expires_at'] === 'number') {
    return obj['expires_at'];
  }
  if (typeof obj['expiresAt'] === 'number') {
    return obj['expiresAt'];
  }
  if (typeof obj['expires_in'] === 'number') {
    // Convert expires_in (seconds from now) to absolute timestamp
    return Math.floor(Date.now() / 1000) + (obj['expires_in'] as number);
  }
  if (typeof obj['expiresIn'] === 'number') {
    return Math.floor(Date.now() / 1000) + (obj['expiresIn'] as number);
  }

  // Nested in data object
  if (obj['data'] && typeof obj['data'] === 'object') {
    const data = obj['data'] as Record<string, unknown>;
    if (typeof data['expires_at'] === 'number') {
      return data['expires_at'];
    }
    if (typeof data['expiresAt'] === 'number') {
      return data['expiresAt'];
    }
    if (typeof data['expires_in'] === 'number') {
      return Math.floor(Date.now() / 1000) + (data['expires_in'] as number);
    }
    if (typeof data['expiresIn'] === 'number') {
      return Math.floor(Date.now() / 1000) + (data['expiresIn'] as number);
    }
  }

  return undefined;
}

/**
 * Create authorization headers for JWT authentication.
 */
export function createJWTHeaders(token: string): Record<string, string> {
  return {
    Authorization: `Bearer ${token}`,
  };
}

/**
 * Check if a JWT token is expired.
 */
export function isTokenExpired(expiresAt: number | undefined): boolean {
  if (expiresAt === undefined) {
    // If no expiration, assume valid
    return false;
  }
  // Add 30 second buffer for clock skew
  return Date.now() / 1000 > expiresAt - 30;
}
