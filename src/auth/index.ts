/**
 * Authentication module index for FlowProof.
 * Provides a unified interface for all authentication strategies.
 */

import type { Page, BrowserContext } from 'playwright';
import { Result, ok, err } from '../utils/result.js';
import { createError, type FlowProofError } from '../types/errors.js';
import type { AuthConfig } from '../config/schema.js';
import { logger } from '../utils/logger.js';
import {
  authenticateWithSessionCookie,
  type SessionCookieAuthResult,
} from './session-cookie.js';
import {
  authenticateWithJWT,
  createJWTHeaders,
  isTokenExpired,
  type JWTAuthResult,
} from './jwt.js';
import {
  authenticateWithAPIKey,
  createAPIKeyHeaders,
  DEFAULT_API_KEY_HEADER,
  type APIKeyAuthResult,
} from './api-key.js';

export * from './session-cookie.js';
export * from './jwt.js';
export * from './api-key.js';

/**
 * Authentication result union type.
 */
export type AuthResult =
  | { strategy: 'none'; authenticated: false }
  | { strategy: 'session_cookie'; authenticated: true; result: SessionCookieAuthResult }
  | { strategy: 'jwt'; authenticated: true; result: JWTAuthResult }
  | { strategy: 'api_key'; authenticated: true; result: APIKeyAuthResult };

/**
 * Authentication context that can be used throughout a test run.
 */
export interface AuthContext {
  readonly strategy: AuthConfig['strategy'];
  readonly role: string;
  readonly authenticated: boolean;
  readonly headers: Record<string, string>;
  readonly jwtToken?: string;
  readonly jwtExpiresAt?: number;
}

/**
 * Options for the authentication dispatcher.
 */
export interface AuthenticateOptions {
  readonly page: Page;
  readonly context: BrowserContext;
  readonly config: AuthConfig;
  readonly role: string;
  readonly appUrl: string;
  readonly timeout_ms: number;
}

/**
 * Authenticate using the configured strategy.
 * This is the main entry point for authentication.
 */
export async function authenticate(
  options: AuthenticateOptions
): Promise<Result<AuthContext, FlowProofError>> {
  const { config, role } = options;

  logger.info(
    { strategy: config.strategy, role },
    'Starting authentication'
  );

  if (config.strategy === 'none') {
    logger.info({ role }, 'No authentication strategy configured');
    return ok({
      strategy: 'none',
      role,
      authenticated: false,
      headers: {},
    });
  }

  // Validate role exists in config
  if (!config.roles[role]) {
    return err(
      createError('AUTH_FAILED', `Role '${role}' not found in auth configuration`, {
        role,
        availableRoles: Object.keys(config.roles),
        strategy: config.strategy,
      })
    );
  }

  switch (config.strategy) {
    case 'session_cookie': {
      const result = await authenticateWithSessionCookie(options);
      if (result.isErr()) {
        return result;
      }
      return ok({
        strategy: 'session_cookie',
        role,
        authenticated: true,
        headers: {}, // Session cookies are handled by the browser context
      });
    }

    case 'jwt': {
      const result = await authenticateWithJWT(options);
      if (result.isErr()) {
        return result;
      }
      return ok({
        strategy: 'jwt',
        role,
        authenticated: true,
        headers: createJWTHeaders(result.value.token),
        jwtToken: result.value.token,
        jwtExpiresAt: result.value.expiresAt,
      });
    }

    case 'api_key': {
      const result = authenticateWithAPIKey({ config, role });
      if (result.isErr()) {
        return result;
      }
      return ok({
        strategy: 'api_key',
        role,
        authenticated: true,
        headers: createAPIKeyHeaders(
          result.value.headerValue,
          result.value.headerName
        ),
      });
    }

    default: {
      const exhaustiveCheck: never = config.strategy;
      return err(
        createError('AUTH_FAILED', `Unknown auth strategy: ${exhaustiveCheck}`, {
          strategy: config.strategy,
        })
      );
    }
  }
}

/**
 * Check if re-authentication is needed (e.g., JWT expired).
 */
export function needsReauthentication(authContext: AuthContext): boolean {
  if (!authContext.authenticated) {
    return false;
  }

  if (authContext.strategy === 'jwt' && authContext.jwtExpiresAt) {
    return isTokenExpired(authContext.jwtExpiresAt);
  }

  return false;
}

/**
 * Get the default role from config, or undefined if no roles defined.
 */
export function getDefaultRole(config: AuthConfig): string | undefined {
  const roles = Object.keys(config.roles);
  return roles.length > 0 ? roles[0] : undefined;
}
