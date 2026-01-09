/**
 * Classification rules for matching errors to codes.
 * Rule-based error classification without LLM.
 */

import type { ErrorCode, ErrorCategory } from '../types/errors.js';

export interface ClassificationRule {
  readonly name: string;
  readonly priority: number; // Lower = checked first
  readonly match: (context: ErrorContext) => boolean;
  readonly errorCode: ErrorCode;
  readonly confidence: number; // 0-1, how confident this rule is
}

export interface ErrorContext {
  readonly message: string;
  readonly stack?: string;
  readonly action?: string;
  readonly selector?: string;
  readonly url?: string;
  readonly status?: number;
  readonly playwrightErrorType?: string;
}

/**
 * Classification rules ordered by priority.
 */
export const classificationRules: readonly ClassificationRule[] = [
  // ============ SAFETY RULES (highest priority) ============
  {
    name: 'blocked-url',
    priority: 1,
    match: (ctx) =>
      ctx.message.toLowerCase().includes('blocked') &&
      ctx.message.toLowerCase().includes('url'),
    errorCode: 'SAFETY_BLOCKED_URL',
    confidence: 0.95,
  },
  {
    name: 'blocked-selector',
    priority: 2,
    match: (ctx) =>
      ctx.message.toLowerCase().includes('blocked') &&
      ctx.message.toLowerCase().includes('selector'),
    errorCode: 'SAFETY_BLOCKED_SELECTOR',
    confidence: 0.95,
  },
  {
    name: 'testid-required',
    priority: 3,
    match: (ctx) =>
      ctx.message.toLowerCase().includes('data-testid') &&
      ctx.message.toLowerCase().includes('required'),
    errorCode: 'SAFETY_TESTID_REQUIRED',
    confidence: 0.95,
  },

  // ============ TIMEOUT RULES ============
  {
    name: 'playwright-timeout',
    priority: 10,
    match: (ctx) =>
      ctx.playwrightErrorType === 'TimeoutError' ||
      ctx.message.includes('Timeout') ||
      ctx.message.includes('timeout') ||
      ctx.message.includes('exceeded'),
    errorCode: 'TIMEOUT_EXCEEDED',
    confidence: 0.9,
  },
  {
    name: 'navigation-timeout',
    priority: 11,
    match: (ctx) =>
      (ctx.message.includes('Timeout') || ctx.message.includes('timeout')) &&
      (ctx.action === 'goto' || ctx.message.includes('navigation')),
    errorCode: 'NAVIGATION_TIMEOUT',
    confidence: 0.9,
  },

  // ============ SELECTOR RULES ============
  {
    name: 'selector-not-found',
    priority: 20,
    match: (ctx) =>
      ctx.message.includes('waiting for locator') ||
      ctx.message.includes('locator resolved to') ||
      ctx.message.includes('no element matching') ||
      ctx.message.includes('Element not found') ||
      ctx.message.includes('element is not attached'),
    errorCode: 'SELECTOR_NOT_FOUND',
    confidence: 0.9,
  },
  {
    name: 'selector-strict-mode',
    priority: 21,
    match: (ctx) =>
      ctx.message.includes('strict mode violation') ||
      ctx.message.includes('resolved to') && ctx.message.includes('elements'),
    errorCode: 'SELECTOR_AMBIGUOUS',
    confidence: 0.9,
  },

  // ============ ACTIONABILITY RULES ============
  {
    name: 'not-visible',
    priority: 30,
    match: (ctx) =>
      ctx.message.includes('element is not visible') ||
      ctx.message.includes('visibility: hidden') ||
      ctx.message.includes('display: none'),
    errorCode: 'ACTIONABILITY_NOT_VISIBLE',
    confidence: 0.9,
  },
  {
    name: 'not-enabled',
    priority: 31,
    match: (ctx) =>
      ctx.message.includes('element is not enabled') ||
      ctx.message.includes('disabled'),
    errorCode: 'ACTIONABILITY_NOT_ENABLED',
    confidence: 0.9,
  },
  {
    name: 'detached',
    priority: 32,
    match: (ctx) =>
      ctx.message.includes('detached from DOM') ||
      ctx.message.includes('element is not attached'),
    errorCode: 'ACTIONABILITY_DETACHED',
    confidence: 0.9,
  },
  {
    name: 'intercepted',
    priority: 33,
    match: (ctx) =>
      ctx.message.includes('intercept') ||
      ctx.message.includes('Other element would receive'),
    errorCode: 'ACTIONABILITY_INTERCEPTED',
    confidence: 0.9,
  },

  // ============ NETWORK/API RULES ============
  {
    name: 'api-status-4xx',
    priority: 40,
    match: (ctx) =>
      ctx.action === 'api_call' &&
      ctx.status !== undefined &&
      ctx.status >= 400 &&
      ctx.status < 500,
    errorCode: 'API_STATUS_MISMATCH',
    confidence: 0.95,
  },
  {
    name: 'api-status-5xx',
    priority: 41,
    match: (ctx) =>
      ctx.action === 'api_call' &&
      ctx.status !== undefined &&
      ctx.status >= 500,
    errorCode: 'NETWORK_ERROR',
    confidence: 0.9,
  },
  {
    name: 'network-error',
    priority: 42,
    match: (ctx) =>
      ctx.message.includes('net::ERR_') ||
      ctx.message.includes('ECONNREFUSED') ||
      ctx.message.includes('ENOTFOUND') ||
      ctx.message.includes('network') ||
      ctx.message.includes('fetch failed'),
    errorCode: 'NETWORK_ERROR',
    confidence: 0.9,
  },

  // ============ NAVIGATION RULES ============
  {
    name: 'navigation-failed',
    priority: 50,
    match: (ctx) =>
      ctx.action === 'goto' &&
      (ctx.message.includes('failed') ||
        ctx.message.includes('error') ||
        (ctx.status !== undefined && ctx.status >= 400)),
    errorCode: 'NAVIGATION_FAILED',
    confidence: 0.85,
  },

  // ============ ASSERTION RULES ============
  {
    name: 'assertion-failed',
    priority: 60,
    match: (ctx) =>
      ctx.action === 'assert' &&
      (ctx.message.includes('expected') ||
        ctx.message.includes('assertion') ||
        ctx.message.includes('mismatch')),
    errorCode: 'ASSERTION_FAILED',
    confidence: 0.9,
  },

  // ============ AUTH RULES ============
  {
    name: 'auth-failed',
    priority: 70,
    match: (ctx) =>
      ctx.message.toLowerCase().includes('auth') ||
      ctx.message.toLowerCase().includes('login') ||
      ctx.message.toLowerCase().includes('401') ||
      ctx.message.toLowerCase().includes('403') ||
      ctx.message.toLowerCase().includes('unauthorized'),
    errorCode: 'AUTH_LOGIN_FAILED',
    confidence: 0.8,
  },

  // ============ VARIABLE RULES ============
  {
    name: 'variable-not-found',
    priority: 80,
    match: (ctx) =>
      ctx.message.includes('Variable') &&
      ctx.message.includes('not found'),
    errorCode: 'VAR_NOT_FOUND',
    confidence: 0.95,
  },
  {
    name: 'variable-path-invalid',
    priority: 81,
    match: (ctx) =>
      ctx.message.includes('path') &&
      ctx.message.includes('invalid'),
    errorCode: 'VAR_PATH_INVALID',
    confidence: 0.9,
  },
];

/**
 * Get rules sorted by priority.
 */
export function getSortedRules(): readonly ClassificationRule[] {
  return [...classificationRules].sort((a, b) => a.priority - b.priority);
}

/**
 * Find matching rules for an error context.
 */
export function findMatchingRules(context: ErrorContext): ClassificationRule[] {
  return getSortedRules().filter((rule) => rule.match(context));
}

/**
 * Get the best matching rule for an error context.
 */
export function getBestMatchingRule(
  context: ErrorContext
): ClassificationRule | undefined {
  const matching = findMatchingRules(context);
  return matching[0]; // First match has highest priority
}
