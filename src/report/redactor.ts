/**
 * Sensitive data redaction for FlowProof reports.
 * Ensures sensitive information is not exposed in reports.
 */

import type { RedactConfigSchema } from '../config/schema.js';
import { z } from 'zod';

type RedactConfig = z.infer<typeof RedactConfigSchema>;

const DEFAULT_PATTERNS = [
  'password',
  'token',
  'secret',
  'api_key',
  'apikey',
  'api-key',
  'authorization',
  'cookie',
  'set-cookie',
  'bearer',
  'credential',
  'private',
];

const REDACTED_VALUE = '[REDACTED]';

/**
 * Redactor for sensitive data.
 */
export class Redactor {
  private readonly patterns: readonly string[];
  private readonly enabled: boolean;

  constructor(config?: Partial<RedactConfig>) {
    this.enabled = config?.enabled ?? true;
    this.patterns = config?.patterns ?? DEFAULT_PATTERNS;
  }

  /**
   * Check if a key name should be redacted.
   */
  shouldRedact(key: string): boolean {
    if (!this.enabled) return false;

    const lowerKey = key.toLowerCase();
    return this.patterns.some((pattern) =>
      lowerKey.includes(pattern.toLowerCase())
    );
  }

  /**
   * Redact sensitive values from an object.
   */
  redactObject<T extends Record<string, unknown>>(obj: T): T {
    if (!this.enabled) return obj;

    const redacted: Record<string, unknown> = {};

    for (const [key, value] of Object.entries(obj)) {
      if (this.shouldRedact(key)) {
        redacted[key] = REDACTED_VALUE;
      } else if (value !== null && typeof value === 'object') {
        if (Array.isArray(value)) {
          redacted[key] = value.map((item) =>
            item !== null && typeof item === 'object'
              ? this.redactObject(item as Record<string, unknown>)
              : item
          );
        } else {
          redacted[key] = this.redactObject(value as Record<string, unknown>);
        }
      } else {
        redacted[key] = value;
      }
    }

    return redacted as T;
  }

  /**
   * Redact sensitive values from headers.
   */
  redactHeaders(headers: Record<string, string>): Record<string, string> {
    if (!this.enabled) return headers;

    const redacted: Record<string, string> = {};

    for (const [key, value] of Object.entries(headers)) {
      if (this.shouldRedact(key)) {
        redacted[key] = REDACTED_VALUE;
      } else {
        redacted[key] = value;
      }
    }

    return redacted;
  }

  /**
   * Redact sensitive values from a URL.
   */
  redactUrl(url: string): string {
    if (!this.enabled) return url;

    try {
      const parsed = new URL(url);

      // Redact password in URL
      if (parsed.password) {
        parsed.password = REDACTED_VALUE;
      }

      // Redact sensitive query parameters
      for (const key of parsed.searchParams.keys()) {
        if (this.shouldRedact(key)) {
          parsed.searchParams.set(key, REDACTED_VALUE);
        }
      }

      return parsed.toString();
    } catch {
      // If URL parsing fails, return as-is
      return url;
    }
  }

  /**
   * Redact sensitive values from a string (for logs/messages).
   */
  redactString(str: string): string {
    if (!this.enabled) return str;

    let result = str;

    // Redact potential JWT tokens
    result = result.replace(
      /eyJ[A-Za-z0-9_-]*\.eyJ[A-Za-z0-9_-]*\.[A-Za-z0-9_-]*/g,
      REDACTED_VALUE
    );

    // Redact potential API keys (common formats)
    result = result.replace(
      /[A-Za-z0-9]{32,}/g,
      (match) => {
        // Only redact if it looks like a key (not a hash or UUID)
        if (match.length >= 40) {
          return REDACTED_VALUE;
        }
        return match;
      }
    );

    return result;
  }

  /**
   * Get the patterns being used for redaction.
   */
  getPatterns(): readonly string[] {
    return this.patterns;
  }

  /**
   * Check if redaction is enabled.
   */
  isEnabled(): boolean {
    return this.enabled;
  }
}

/**
 * Create a redactor instance.
 */
export function createRedactor(config?: Partial<RedactConfig>): Redactor {
  return new Redactor(config);
}

/**
 * Default redactor instance.
 */
export const defaultRedactor = new Redactor();
