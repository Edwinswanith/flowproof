/**
 * Selector safety guard for FlowProof.
 * Validates selectors against blocklist and testid requirements.
 */

import { Result, ok, err } from '../utils/result.js';
import { createError, type FlowProofError } from '../types/errors.js';
import type { SafetyConfig } from '../config/schema.js';

export interface SelectorGuardConfig {
  readonly blockedSelectors: readonly string[];
  readonly requireDataTestid: boolean;
  readonly warnOnMissingTestid: boolean;
}

/**
 * Pattern to match data-testid selectors.
 */
const DATA_TESTID_PATTERN = /^\[data-testid=["']?[^"'\]]+["']?\]$/;

/**
 * More permissive pattern that allows data-testid anywhere in selector.
 */
const DATA_TESTID_CONTAINS_PATTERN = /\[data-testid=["']?[^"'\]]+["']?\]/;

/**
 * Check if a selector is a pure data-testid selector.
 */
export function isDataTestidSelector(selector: string): boolean {
  return DATA_TESTID_PATTERN.test(selector.trim());
}

/**
 * Check if a selector contains data-testid.
 */
export function containsDataTestid(selector: string): boolean {
  return DATA_TESTID_CONTAINS_PATTERN.test(selector);
}

/**
 * Normalize a selector for comparison.
 */
function normalizeSelector(selector: string): string {
  return selector.trim().toLowerCase();
}

/**
 * Check if two selectors match.
 * Supports exact match and wildcard patterns.
 */
function selectorsMatch(selector: string, pattern: string): boolean {
  const normalizedSelector = normalizeSelector(selector);
  const normalizedPattern = normalizeSelector(pattern);

  // Exact match
  if (normalizedSelector === normalizedPattern) {
    return true;
  }

  // Wildcard match (pattern contains *)
  if (normalizedPattern.includes('*')) {
    const regex = new RegExp(
      '^' + normalizedPattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\\\*/g, '.*') + '$'
    );
    return regex.test(normalizedSelector);
  }

  // Check if selector contains the pattern
  if (normalizedSelector.includes(normalizedPattern)) {
    return true;
  }

  return false;
}

export interface SelectorValidationResult {
  readonly valid: boolean;
  readonly error?: FlowProofError;
  readonly warning?: string;
}

/**
 * Selector guard for validating element selectors.
 */
export class SelectorGuard {
  private readonly blockedSelectors: readonly string[];
  private readonly requireDataTestid: boolean;
  private readonly warnOnMissingTestid: boolean;

  constructor(config: SelectorGuardConfig) {
    this.blockedSelectors = config.blockedSelectors;
    this.requireDataTestid = config.requireDataTestid;
    this.warnOnMissingTestid = config.warnOnMissingTestid;
  }

  /**
   * Create from SafetyConfig.
   */
  static fromConfig(safety: SafetyConfig): SelectorGuard {
    return new SelectorGuard({
      blockedSelectors: safety.blocked_selectors,
      requireDataTestid: safety.require_data_testid,
      warnOnMissingTestid: safety.warn_on_missing_testid,
    });
  }

  /**
   * Validate a selector.
   */
  validate(selector: string): Result<SelectorValidationResult, FlowProofError> {
    // Check blocked selectors
    for (const blocked of this.blockedSelectors) {
      if (selectorsMatch(selector, blocked)) {
        return err(
          createError(
            'SAFETY_BLOCKED_SELECTOR',
            `Selector "${selector}" is blocked by safety configuration`,
            {
              selector,
              matchedPattern: blocked,
              blockedSelectors: this.blockedSelectors,
            }
          )
        );
      }
    }

    // Check data-testid requirement
    if (this.requireDataTestid && !containsDataTestid(selector)) {
      return err(
        createError(
          'SAFETY_TESTID_REQUIRED',
          `Selector "${selector}" does not use data-testid. All selectors must use [data-testid="..."] when require_data_testid is enabled.`,
          { selector }
        )
      );
    }

    // Generate warning if needed
    let warning: string | undefined;
    if (this.warnOnMissingTestid && !containsDataTestid(selector)) {
      warning = `Selector "${selector}" does not use data-testid. Consider using [data-testid="..."] for more stable selectors.`;
    }

    return ok({
      valid: true,
      warning,
    });
  }

  /**
   * Check if a selector is blocked (without returning error).
   */
  isBlocked(selector: string): boolean {
    for (const blocked of this.blockedSelectors) {
      if (selectorsMatch(selector, blocked)) {
        return true;
      }
    }
    return false;
  }

  /**
   * Check if a selector would trigger a warning.
   */
  shouldWarn(selector: string): boolean {
    return this.warnOnMissingTestid && !containsDataTestid(selector);
  }

  /**
   * Validate multiple selectors.
   */
  validateAll(selectors: readonly string[]): Result<SelectorValidationResult[], FlowProofError> {
    const results: SelectorValidationResult[] = [];

    for (const selector of selectors) {
      const result = this.validate(selector);
      if (result.isErr()) {
        return result;
      }
      results.push(result.value);
    }

    return ok(results);
  }
}

/**
 * Extract all selectors from a selector string.
 * Handles comma-separated selectors.
 */
export function extractSelectors(selectorString: string): string[] {
  return selectorString
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

/**
 * Validate a CSS selector syntax (basic check).
 */
export function isValidCssSelector(selector: string): boolean {
  // Basic validation - doesn't catch all invalid selectors
  try {
    // Check for obviously invalid patterns
    if (selector.trim().length === 0) return false;
    if (/[<>]/.test(selector)) return false;

    // Try to create a minimal check using common patterns
    const validPatterns = [
      /^\[[\w-]+=["']?[^"'\]]+["']?\]$/, // Attribute selector
      /^#[\w-]+$/, // ID selector
      /^\.[\w-]+$/, // Class selector
      /^[\w-]+$/, // Tag selector
      /^[\w-]+\[[\w-]+=["']?[^"'\]]+["']?\]$/, // Tag + attribute
      /^[\w-]+#[\w-]+$/, // Tag + ID
      /^[\w-]+\.[\w-]+$/, // Tag + class
    ];

    // Allow complex selectors that include basic valid patterns
    return validPatterns.some((pattern) => pattern.test(selector)) ||
           selector.includes(' ') || // Descendant combinator
           selector.includes('>') || // Child combinator
           selector.includes('+') || // Adjacent sibling
           selector.includes('~') || // General sibling
           selector.includes(':'); // Pseudo-class/element
  } catch {
    return false;
  }
}
