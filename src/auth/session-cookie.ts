/**
 * Session cookie authentication strategy for FlowProof.
 * Handles form-based and API-based login to establish session cookies.
 */

import type { Page, BrowserContext } from 'playwright';
import { Result, ok, err } from '../utils/result.js';
import { createError, type FlowProofError } from '../types/errors.js';
import type { AuthConfig } from '../config/schema.js';
import { logger } from '../utils/logger.js';

export interface SessionCookieAuthOptions {
  readonly page: Page;
  readonly context: BrowserContext;
  readonly config: AuthConfig;
  readonly role: string;
  readonly appUrl: string;
  readonly timeout_ms: number;
}

export interface SessionCookieAuthResult {
  readonly authenticated: boolean;
  readonly role: string;
  readonly cookies: ReadonlyArray<{
    readonly name: string;
    readonly domain: string;
  }>;
  readonly duration_ms: number;
}

/**
 * Authenticate using session cookie strategy.
 * Supports form_submit and api_post login methods.
 */
export async function authenticateWithSessionCookie(
  options: SessionCookieAuthOptions
): Promise<Result<SessionCookieAuthResult, FlowProofError>> {
  const { page, context, config, role, appUrl, timeout_ms } = options;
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
      createError('AUTH_FAILED', 'Login configuration is required for session_cookie strategy', {
        strategy: config.strategy,
      })
    );
  }

  const loginConfig = config.login;
  const loginUrl = loginConfig.url.startsWith('http')
    ? loginConfig.url
    : `${appUrl.replace(/\/$/, '')}${loginConfig.url.startsWith('/') ? '' : '/'}${loginConfig.url}`;

  logger.info({ role, method: loginConfig.method, url: loginUrl }, 'Starting session cookie authentication');

  try {
    if (loginConfig.method === 'form_submit') {
      return await authenticateViaForm(
        page,
        context,
        loginUrl,
        credentials,
        loginConfig.selectors,
        role,
        timeout_ms,
        startTime
      );
    } else {
      return await authenticateViaApi(
        page,
        context,
        loginUrl,
        credentials,
        loginConfig.selectors,
        role,
        appUrl,
        timeout_ms,
        startTime
      );
    }
  } catch (error) {
    const duration_ms = Date.now() - startTime;
    logger.error({ error, role, duration_ms }, 'Session cookie authentication failed');

    return err(
      createError('AUTH_FAILED', `Authentication failed for role '${role}': ${error instanceof Error ? error.message : 'Unknown error'}`, {
        role,
        method: loginConfig.method,
        duration_ms,
      })
    );
  }
}

/**
 * Authenticate using form submission.
 */
async function authenticateViaForm(
  page: Page,
  context: BrowserContext,
  loginUrl: string,
  credentials: { email: string; password: string },
  selectors: { email: string; password: string; submit: string; success: string },
  role: string,
  timeout_ms: number,
  startTime: number
): Promise<Result<SessionCookieAuthResult, FlowProofError>> {
  // Navigate to login page
  logger.debug({ url: loginUrl }, 'Navigating to login page');
  const response = await page.goto(loginUrl, {
    waitUntil: 'networkidle',
    timeout: timeout_ms,
  });

  if (!response) {
    return err(
      createError('AUTH_FAILED', 'Failed to navigate to login page: no response', {
        url: loginUrl,
        role,
      })
    );
  }

  if (response.status() >= 400) {
    return err(
      createError('AUTH_FAILED', `Login page returned error status: ${response.status()}`, {
        url: loginUrl,
        status: response.status(),
        role,
      })
    );
  }

  // Fill email field
  logger.debug({ selector: selectors.email }, 'Filling email field');
  const emailInput = page.locator(selectors.email);
  await emailInput.waitFor({ state: 'visible', timeout: timeout_ms });
  await emailInput.fill(credentials.email);

  // Fill password field
  logger.debug({ selector: selectors.password }, 'Filling password field');
  const passwordInput = page.locator(selectors.password);
  await passwordInput.waitFor({ state: 'visible', timeout: timeout_ms });
  await passwordInput.fill(credentials.password);

  // Click submit button
  logger.debug({ selector: selectors.submit }, 'Clicking submit button');
  const submitButton = page.locator(selectors.submit);
  await submitButton.waitFor({ state: 'visible', timeout: timeout_ms });
  await submitButton.click();

  // Wait for success indicator
  logger.debug({ selector: selectors.success }, 'Waiting for success indicator');
  try {
    const successElement = page.locator(selectors.success);
    await successElement.waitFor({ state: 'visible', timeout: timeout_ms });
  } catch {
    return err(
      createError('AUTH_FAILED', `Login failed: success indicator '${selectors.success}' not found`, {
        role,
        successSelector: selectors.success,
      })
    );
  }

  // Get cookies after successful login
  const cookies = await context.cookies();
  const duration_ms = Date.now() - startTime;

  logger.info(
    { role, cookieCount: cookies.length, duration_ms },
    'Session cookie authentication successful'
  );

  return ok({
    authenticated: true,
    role,
    cookies: cookies.map((c) => ({ name: c.name, domain: c.domain })),
    duration_ms,
  });
}

/**
 * Authenticate using API POST request.
 */
async function authenticateViaApi(
  page: Page,
  context: BrowserContext,
  loginUrl: string,
  credentials: { email: string; password: string },
  selectors: { email: string; password: string; submit: string; success: string },
  role: string,
  appUrl: string,
  timeout_ms: number,
  startTime: number
): Promise<Result<SessionCookieAuthResult, FlowProofError>> {
  // Make API request using page context to capture cookies
  logger.debug({ url: loginUrl }, 'Sending API login request');

  const response = await page.request.post(loginUrl, {
    data: {
      email: credentials.email,
      password: credentials.password,
    },
    timeout: timeout_ms,
  });

  if (!response.ok()) {
    let errorMessage = `Login API returned status ${response.status()}`;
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

  // Navigate to app to verify cookies are set and UI reflects logged-in state
  logger.debug({ url: appUrl }, 'Navigating to app to verify authentication');
  await page.goto(appUrl, { waitUntil: 'networkidle', timeout: timeout_ms });

  // Wait for success indicator (e.g., user menu, dashboard element)
  logger.debug({ selector: selectors.success }, 'Waiting for success indicator after API login');
  try {
    const successElement = page.locator(selectors.success);
    await successElement.waitFor({ state: 'visible', timeout: timeout_ms });
  } catch {
    return err(
      createError('AUTH_FAILED', `API login succeeded but success indicator '${selectors.success}' not found`, {
        role,
        successSelector: selectors.success,
      })
    );
  }

  // Get cookies after successful login
  const cookies = await context.cookies();
  const duration_ms = Date.now() - startTime;

  logger.info(
    { role, cookieCount: cookies.length, duration_ms },
    'API-based session cookie authentication successful'
  );

  return ok({
    authenticated: true,
    role,
    cookies: cookies.map((c) => ({ name: c.name, domain: c.domain })),
    duration_ms,
  });
}
