/**
 * URL safety guard for FlowProof.
 * Validates URLs against allowlist and blocklist.
 */

import { Result, ok, err } from '../utils/result.js';
import { createError, type FlowProofError } from '../types/errors.js';
import type { SafetyConfig } from '../config/schema.js';

export interface UrlGuardConfig {
  readonly allowedBaseUrls: readonly string[];
  readonly blockedUrls: readonly string[];
  readonly appUrl: string;
}

/**
 * Normalize a URL for comparison.
 */
function normalizeUrl(url: string): string {
  try {
    const parsed = new URL(url);
    // Remove trailing slash for consistency
    return `${parsed.protocol}//${parsed.host}${parsed.pathname.replace(/\/$/, '')}`;
  } catch {
    // If not a full URL, treat as path
    return url.toLowerCase().replace(/\/$/, '');
  }
}

/**
 * Check if a URL is a relative path.
 */
export function isRelativeUrl(url: string): boolean {
  return url.startsWith('/') && !url.startsWith('//');
}

/**
 * Resolve a potentially relative URL against a base URL.
 */
export function resolveUrl(url: string, baseUrl: string): string {
  if (isRelativeUrl(url)) {
    try {
      const base = new URL(baseUrl);
      return `${base.protocol}//${base.host}${url}`;
    } catch {
      return url;
    }
  }
  return url;
}

/**
 * Check if a URL matches a pattern.
 * Patterns can be:
 * - Exact match
 * - Prefix match (pattern ends with *)
 * - Path prefix match (/admin blocks /admin/*)
 */
function matchesPattern(url: string, pattern: string): boolean {
  const normalizedUrl = normalizeUrl(url);
  const normalizedPattern = pattern.replace(/\/$/, '');

  // Exact match
  if (normalizedUrl === normalizedPattern) {
    return true;
  }

  // Wildcard suffix match
  if (normalizedPattern.endsWith('*')) {
    const prefix = normalizedPattern.slice(0, -1);
    return normalizedUrl.startsWith(prefix);
  }

  // Path prefix match (e.g., /admin matches /admin/delete)
  if (normalizedUrl.startsWith(normalizedPattern + '/')) {
    return true;
  }

  // Check if URL path starts with pattern (for relative patterns)
  try {
    const parsedUrl = new URL(url);
    if (parsedUrl.pathname.startsWith(normalizedPattern)) {
      return true;
    }
  } catch {
    // Not a full URL, try direct comparison
    if (url.startsWith(normalizedPattern)) {
      return true;
    }
  }

  return false;
}

/**
 * URL guard for validating navigation targets.
 */
export class UrlGuard {
  private readonly allowedBaseUrls: readonly string[];
  private readonly blockedUrls: readonly string[];
  private readonly appUrl: string;

  constructor(config: UrlGuardConfig) {
    this.allowedBaseUrls = config.allowedBaseUrls;
    this.blockedUrls = config.blockedUrls;
    this.appUrl = config.appUrl;
  }

  /**
   * Create from SafetyConfig and app URL.
   */
  static fromConfig(safety: SafetyConfig, appUrl: string): UrlGuard {
    return new UrlGuard({
      allowedBaseUrls: safety.allowed_base_urls,
      blockedUrls: safety.blocked_urls,
      appUrl,
    });
  }

  /**
   * Validate that a URL is allowed.
   */
  validate(url: string): Result<void, FlowProofError> {
    // Resolve relative URLs
    const resolvedUrl = resolveUrl(url, this.appUrl);

    // Check blocked URLs first (higher priority)
    for (const blocked of this.blockedUrls) {
      const resolvedBlocked = resolveUrl(blocked, this.appUrl);
      if (matchesPattern(resolvedUrl, resolvedBlocked)) {
        return err(
          createError(
            'SAFETY_BLOCKED_URL',
            `URL "${url}" is blocked by safety configuration`,
            {
              url,
              resolvedUrl,
              matchedPattern: blocked,
              blockedUrls: this.blockedUrls,
            }
          )
        );
      }
    }

    // Check if URL is within allowed base URLs
    const isAllowed = this.allowedBaseUrls.some((allowed) => {
      try {
        const allowedBase = new URL(allowed);
        const targetUrl = new URL(resolvedUrl);

        // Check protocol and host match
        return (
          targetUrl.protocol === allowedBase.protocol &&
          targetUrl.host === allowedBase.host
        );
      } catch {
        // If parsing fails, try string prefix match
        return resolvedUrl.startsWith(allowed);
      }
    });

    if (!isAllowed) {
      return err(
        createError(
          'SAFETY_BASE_URL_DENIED',
          `URL "${url}" is not within allowed base URLs`,
          {
            url,
            resolvedUrl,
            allowedBaseUrls: this.allowedBaseUrls,
          }
        )
      );
    }

    return ok(undefined);
  }

  /**
   * Validate that the app URL is allowed.
   */
  validateAppUrl(): Result<void, FlowProofError> {
    return this.validate(this.appUrl);
  }

  /**
   * Check if a URL would be blocked (without returning error).
   */
  isBlocked(url: string): boolean {
    const result = this.validate(url);
    return result.isErr();
  }

  /**
   * Get the reason why a URL is blocked.
   */
  getBlockReason(url: string): string | null {
    const result = this.validate(url);
    if (result.isErr()) {
      return result.error.message;
    }
    return null;
  }
}
