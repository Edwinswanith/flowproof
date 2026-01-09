/**
 * Assert action executor for FlowProof.
 */

import type { Page } from 'playwright';
import { Result, ok, err, tryCatchAsync } from '../../utils/result.js';
import { createError, type FlowProofError } from '../../types/errors.js';
import type { AssertStep, ComparisonOperator, AssertionType } from '../../scenario/schema.js';

export interface AssertOptions {
  readonly page: Page;
  readonly step: AssertStep;
  readonly timeout_ms: number;
}

export interface AssertResult {
  readonly assertionType: AssertionType;
  readonly passed: boolean;
  readonly actual?: string | number;
  readonly expected?: string | number;
  readonly duration_ms: number;
}

/**
 * Compare values based on comparison operator.
 */
function compareValues(
  actual: string | number,
  expected: string | number,
  comparison: ComparisonOperator
): boolean {
  const actualStr = String(actual);
  const expectedStr = String(expected);

  switch (comparison) {
    case 'equals':
      return actualStr === expectedStr;
    case 'contains':
      return actualStr.includes(expectedStr);
    case 'starts_with':
      return actualStr.startsWith(expectedStr);
    case 'ends_with':
      return actualStr.endsWith(expectedStr);
    case 'matches':
      try {
        const regex = new RegExp(expectedStr);
        return regex.test(actualStr);
      } catch {
        return false;
      }
  }
}

/**
 * Execute URL assertion.
 */
async function assertUrl(
  page: Page,
  expected: string | number,
  comparison: ComparisonOperator
): Promise<{ passed: boolean; actual: string }> {
  const actual = page.url();
  const passed = compareValues(actual, expected, comparison);
  return { passed, actual };
}

/**
 * Execute text assertion.
 */
async function assertText(
  page: Page,
  selector: string,
  expected: string | number,
  comparison: ComparisonOperator,
  timeout_ms: number
): Promise<Result<{ passed: boolean; actual: string }, FlowProofError>> {
  return tryCatchAsync(
    async () => {
      const element = await page.waitForSelector(selector, { timeout: timeout_ms });
      if (!element) {
        throw new Error(`Element not found: ${selector}`);
      }
      const actual = await element.textContent() ?? '';
      const passed = compareValues(actual, expected, comparison);
      return { passed, actual };
    },
    (error) =>
      createError(
        'ASSERTION_ELEMENT_NOT_FOUND',
        `Element for assertion not found: ${selector}`,
        { selector },
        error instanceof Error ? error : undefined
      )
  );
}

/**
 * Execute visibility assertion.
 */
async function assertVisible(
  page: Page,
  selector: string,
  shouldBeVisible: boolean,
  timeout_ms: number
): Promise<Result<{ passed: boolean; actual: string }, FlowProofError>> {
  return tryCatchAsync(
    async () => {
      const element = await page.$(selector);

      if (!element) {
        return {
          passed: !shouldBeVisible,
          actual: 'not found',
        };
      }

      const isVisible = await element.isVisible();
      const passed = isVisible === shouldBeVisible;
      return {
        passed,
        actual: isVisible ? 'visible' : 'not visible',
      };
    },
    (error) =>
      createError(
        'ASSERTION_ELEMENT_NOT_FOUND',
        `Error checking visibility: ${selector}`,
        { selector },
        error instanceof Error ? error : undefined
      )
  );
}

/**
 * Execute exists assertion.
 */
async function assertExists(
  page: Page,
  selector: string,
  shouldExist: boolean
): Promise<{ passed: boolean; actual: string }> {
  const element = await page.$(selector);
  const exists = element !== null;
  return {
    passed: exists === shouldExist,
    actual: exists ? 'exists' : 'not exists',
  };
}

/**
 * Execute count assertion.
 */
async function assertCount(
  page: Page,
  selector: string,
  expected: number,
  comparison: ComparisonOperator
): Promise<{ passed: boolean; actual: number }> {
  const elements = await page.$$(selector);
  const actual = elements.length;
  const passed = compareValues(actual, expected, comparison);
  return { passed, actual };
}

/**
 * Execute an assert action.
 */
export async function executeAssert(
  options: AssertOptions
): Promise<Result<AssertResult, FlowProofError>> {
  const { page, step, timeout_ms } = options;
  const { type, selector, expected, comparison = 'equals' } = step;

  const startTime = Date.now();

  try {
    let result: { passed: boolean; actual: string | number };

    switch (type) {
      case 'url': {
        if (expected === undefined) {
          return err(
            createError(
              'ASSERTION_FAILED',
              'URL assertion requires expected value',
              { type }
            )
          );
        }
        result = await assertUrl(page, expected, comparison);
        break;
      }

      case 'text': {
        if (!selector || expected === undefined) {
          return err(
            createError(
              'ASSERTION_FAILED',
              'Text assertion requires selector and expected value',
              { type }
            )
          );
        }
        const textResult = await assertText(page, selector, expected, comparison, step.timeout_ms ?? timeout_ms);
        if (textResult.isErr()) {
          return textResult;
        }
        result = textResult.value;
        break;
      }

      case 'visible': {
        if (!selector) {
          return err(
            createError(
              'ASSERTION_FAILED',
              'Visible assertion requires selector',
              { type }
            )
          );
        }
        const visibleResult = await assertVisible(page, selector, true, step.timeout_ms ?? timeout_ms);
        if (visibleResult.isErr()) {
          return visibleResult;
        }
        result = visibleResult.value;
        break;
      }

      case 'not_visible': {
        if (!selector) {
          return err(
            createError(
              'ASSERTION_FAILED',
              'Not visible assertion requires selector',
              { type }
            )
          );
        }
        const notVisibleResult = await assertVisible(page, selector, false, step.timeout_ms ?? timeout_ms);
        if (notVisibleResult.isErr()) {
          return notVisibleResult;
        }
        result = notVisibleResult.value;
        break;
      }

      case 'exists': {
        if (!selector) {
          return err(
            createError(
              'ASSERTION_FAILED',
              'Exists assertion requires selector',
              { type }
            )
          );
        }
        result = await assertExists(page, selector, true);
        break;
      }

      case 'not_exists': {
        if (!selector) {
          return err(
            createError(
              'ASSERTION_FAILED',
              'Not exists assertion requires selector',
              { type }
            )
          );
        }
        result = await assertExists(page, selector, false);
        break;
      }

      case 'count': {
        if (!selector || expected === undefined || typeof expected !== 'number') {
          return err(
            createError(
              'ASSERTION_FAILED',
              'Count assertion requires selector and numeric expected value',
              { type }
            )
          );
        }
        result = await assertCount(page, selector, expected, comparison);
        break;
      }

      case 'status_code': {
        // status_code is only for api_call, not inline assertions
        return err(
          createError(
            'ASSERTION_FAILED',
            'status_code assertion is only valid for api_call actions',
            { type }
          )
        );
      }

      default: {
        return err(
          createError(
            'ASSERTION_FAILED',
            `Unknown assertion type: ${type}`,
            { type }
          )
        );
      }
    }

    const duration_ms = Date.now() - startTime;

    if (!result.passed) {
      return err(
        createError(
          'ASSERTION_FAILED',
          `Assertion failed: expected ${expected} (${comparison}), got ${result.actual}`,
          {
            type,
            selector,
            expected,
            actual: result.actual,
            comparison,
            duration_ms,
          }
        )
      );
    }

    return ok({
      assertionType: type,
      passed: true,
      actual: result.actual,
      expected,
      duration_ms,
    });
  } catch (error) {
    const duration_ms = Date.now() - startTime;

    return err(
      createError(
        'ASSERTION_FAILED',
        `Assertion error: ${error instanceof Error ? error.message : 'Unknown error'}`,
        { type, selector, expected, duration_ms },
        error instanceof Error ? error : undefined
      )
    );
  }
}
