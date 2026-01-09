/**
 * Reference verification for LLM outputs.
 * Ensures all LLM-generated references exist in actual context.
 */

import type { ErrorAnalysisOutput, LLMSuggestionItem } from '../schemas/error-analysis.js';
import type { SelectorHintsOutput, LLMSelectorHintItem } from '../schemas/selector-hints.js';

export interface ErrorContext {
  readonly selectors: readonly string[];
  readonly urls: readonly string[];
  readonly statusCodes: readonly number[];
  readonly errorMessages: readonly string[];
}

export interface PageContext {
  readonly domSnapshot: string;
  readonly visibleSelectors: readonly string[];
  readonly visibleText: readonly string[];
}

export interface VerificationIssue {
  readonly field: string;
  readonly issue: string;
  readonly value?: unknown;
}

export interface VerificationResult<T> {
  readonly valid: boolean;
  readonly issues: readonly VerificationIssue[];
  readonly sanitizedData: T;
}

/**
 * Validate CSS selector syntax (basic check).
 */
function isValidSelector(selector: string): boolean {
  if (!selector || selector.trim().length === 0) return false;

  // Check for obviously invalid patterns
  if (/[<>]/.test(selector)) return false;

  // Basic valid patterns
  const validStart = /^(\[|#|\.|[a-zA-Z]|:)/;
  return validStart.test(selector.trim());
}

/**
 * Check if a selector exists in the DOM snapshot.
 */
function selectorExistsInDom(selector: string, domSnapshot: string): boolean {
  if (!domSnapshot) return true; // If no snapshot, assume valid

  // Extract data-testid value if present
  const testIdMatch = /\[data-testid=["']?([^"'\]]+)["']?\]/.exec(selector);
  if (testIdMatch?.[1]) {
    return domSnapshot.includes(`data-testid="${testIdMatch[1]}"`) ||
           domSnapshot.includes(`data-testid='${testIdMatch[1]}'`);
  }

  // Extract ID selector
  const idMatch = /^#([\w-]+)/.exec(selector);
  if (idMatch?.[1]) {
    return domSnapshot.includes(`id="${idMatch[1]}"`) ||
           domSnapshot.includes(`id='${idMatch[1]}'`);
  }

  // Extract class selector
  const classMatch = /^\.([\w-]+)/.exec(selector);
  if (classMatch?.[1]) {
    return domSnapshot.includes(`class="${classMatch[1]}"`) ||
           domSnapshot.includes(`class='${classMatch[1]}'`) ||
           domSnapshot.includes(` ${classMatch[1]} `) ||
           domSnapshot.includes(` ${classMatch[1]}"`) ||
           domSnapshot.includes(` ${classMatch[1]}'`);
  }

  // For complex selectors, do a basic substring check
  return true; // Don't reject complex selectors we can't verify
}

/**
 * Reference checker for error analysis outputs.
 */
export class ReferenceChecker {
  /**
   * Verify error analysis references.
   */
  verifyErrorAnalysis(
    analysis: ErrorAnalysisOutput,
    context: ErrorContext
  ): VerificationResult<ErrorAnalysisOutput> {
    const issues: VerificationIssue[] = [];
    let sanitizedAnalysis = { ...analysis };

    // Verify related selector exists in context
    if (analysis.rootCause.relatedSelector) {
      const selector = analysis.rootCause.relatedSelector;

      // Check syntax
      if (!isValidSelector(selector)) {
        issues.push({
          field: 'rootCause.relatedSelector',
          issue: 'Invalid selector syntax',
          value: selector,
        });
        sanitizedAnalysis = {
          ...sanitizedAnalysis,
          rootCause: {
            ...sanitizedAnalysis.rootCause,
            relatedSelector: undefined,
          },
        };
      }
      // Check if selector was mentioned in error context
      else if (!context.selectors.includes(selector)) {
        issues.push({
          field: 'rootCause.relatedSelector',
          issue: 'Selector not found in error context',
          value: selector,
        });
        // Keep the selector but note the issue
      }
    }

    // Verify related status code exists in context
    if (analysis.rootCause.relatedStatusCode !== undefined) {
      if (!context.statusCodes.includes(analysis.rootCause.relatedStatusCode)) {
        issues.push({
          field: 'rootCause.relatedStatusCode',
          issue: 'Status code not found in error context',
          value: analysis.rootCause.relatedStatusCode,
        });
        sanitizedAnalysis = {
          ...sanitizedAnalysis,
          rootCause: {
            ...sanitizedAnalysis.rootCause,
            relatedStatusCode: undefined,
          },
        };
      }
    }

    // Verify suggestion selectors
    const sanitizedSuggestions: LLMSuggestionItem[] = [];
    for (const suggestion of analysis.suggestions) {
      let sanitizedSuggestion = { ...suggestion };

      if (suggestion.suggestedSelector) {
        if (!isValidSelector(suggestion.suggestedSelector)) {
          issues.push({
            field: 'suggestions[].suggestedSelector',
            issue: 'Invalid selector syntax in suggestion',
            value: suggestion.suggestedSelector,
          });
          sanitizedSuggestion = {
            ...sanitizedSuggestion,
            suggestedSelector: undefined,
          };
        }
      }

      sanitizedSuggestions.push(sanitizedSuggestion);
    }

    sanitizedAnalysis = {
      ...sanitizedAnalysis,
      suggestions: sanitizedSuggestions,
    };

    return {
      valid: issues.length === 0,
      issues,
      sanitizedData: sanitizedAnalysis,
    };
  }

  /**
   * Verify selector hints against DOM snapshot.
   */
  verifySelectorHints(
    hints: SelectorHintsOutput,
    pageContext: PageContext
  ): VerificationResult<SelectorHintsOutput> {
    const issues: VerificationIssue[] = [];
    const validHints: LLMSelectorHintItem[] = [];

    for (const hint of hints.hints) {
      // Check syntax
      if (!isValidSelector(hint.selector)) {
        issues.push({
          field: 'hints[].selector',
          issue: 'Invalid selector syntax',
          value: hint.selector,
        });
        continue; // Skip invalid selectors
      }

      // Check if selector exists in DOM
      if (!selectorExistsInDom(hint.selector, pageContext.domSnapshot)) {
        issues.push({
          field: 'hints[].selector',
          issue: 'Selector not found in DOM snapshot',
          value: hint.selector,
        });
        continue; // Skip selectors not in DOM
      }

      validHints.push(hint);
    }

    return {
      valid: issues.length === 0,
      issues,
      sanitizedData: {
        ...hints,
        hints: validHints,
      },
    };
  }

  /**
   * Create error context from execution state.
   */
  static createErrorContext(options: {
    selector?: string;
    url?: string;
    statusCode?: number;
    errorMessage?: string;
    allSelectors?: readonly string[];
    allUrls?: readonly string[];
  }): ErrorContext {
    const selectors = options.allSelectors ? [...options.allSelectors] : [];
    const urls = options.allUrls ? [...options.allUrls] : [];
    const statusCodes: number[] = [];
    const errorMessages: string[] = [];

    if (options.selector && !selectors.includes(options.selector)) {
      selectors.push(options.selector);
    }
    if (options.url && !urls.includes(options.url)) {
      urls.push(options.url);
    }
    if (options.statusCode !== undefined) {
      statusCodes.push(options.statusCode);
    }
    if (options.errorMessage) {
      errorMessages.push(options.errorMessage);
    }

    return { selectors, urls, statusCodes, errorMessages };
  }

  /**
   * Create page context from DOM snapshot.
   */
  static createPageContext(domSnapshot: string): PageContext {
    const visibleSelectors: string[] = [];
    const visibleText: string[] = [];

    // Extract data-testid selectors
    const testIdRegex = /data-testid=["']([^"']+)["']/g;
    let match;
    while ((match = testIdRegex.exec(domSnapshot)) !== null) {
      if (match[1]) {
        visibleSelectors.push(`[data-testid="${match[1]}"]`);
      }
    }

    // Extract IDs
    const idRegex = /\bid=["']([^"']+)["']/g;
    while ((match = idRegex.exec(domSnapshot)) !== null) {
      if (match[1]) {
        visibleSelectors.push(`#${match[1]}`);
      }
    }

    return {
      domSnapshot,
      visibleSelectors,
      visibleText,
    };
  }
}
