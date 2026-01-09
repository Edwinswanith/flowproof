/**
 * Action executors index for FlowProof.
 */

export * from './goto.js';
export * from './click.js';
export * from './fill.js';
export * from './wait.js';
export * from './assert.js';
export * from './api-call.js';

import type { Page, BrowserContext } from 'playwright';
import { Result, ok, err } from '../../utils/result.js';
import { createError, type FlowProofError } from '../../types/errors.js';
import type { Step } from '../../scenario/schema.js';
import { executeGoto } from './goto.js';
import { executeClick } from './click.js';
import { executeFill } from './fill.js';
import { executeWait } from './wait.js';
import { executeAssert } from './assert.js';
import { executeApiCall } from './api-call.js';
import type { VariableStore } from '../../variables/store.js';
import { resolveVariables, createResolverContext } from '../../variables/resolver.js';

export interface ActionContext {
  readonly page: Page;
  readonly context: BrowserContext;
  readonly appUrl: string;
  readonly timeout_ms: number;
  readonly variableStore: VariableStore;
  readonly staticVariables?: Record<string, string>;
  readonly authHeaders?: Record<string, string>;
}

export interface ActionResult {
  readonly success: boolean;
  readonly duration_ms: number;
  readonly details?: Record<string, unknown>;
}

/**
 * Execute a step action.
 */
export async function executeAction(
  step: Step,
  ctx: ActionContext
): Promise<Result<ActionResult, FlowProofError>> {
  const resolverContext = createResolverContext({
    store: ctx.variableStore,
    staticVariables: ctx.staticVariables,
  });

  switch (step.action) {
    case 'goto': {
      // Resolve URL variables
      const urlResult = resolveVariables(step.url, resolverContext);
      if (urlResult.isErr()) {
        return urlResult;
      }

      const result = await executeGoto({
        page: ctx.page,
        step: { ...step, url: urlResult.value },
        appUrl: ctx.appUrl,
        timeout_ms: ctx.timeout_ms,
      });

      if (result.isErr()) {
        return result;
      }

      return ok({
        success: true,
        duration_ms: result.value.duration_ms,
        details: { url: result.value.url, status: result.value.status },
      });
    }

    case 'click': {
      // Resolve selector variables
      const selectorResult = resolveVariables(step.selector, resolverContext);
      if (selectorResult.isErr()) {
        return selectorResult;
      }

      const result = await executeClick({
        page: ctx.page,
        step: { ...step, selector: selectorResult.value },
        timeout_ms: ctx.timeout_ms,
      });

      if (result.isErr()) {
        return result;
      }

      return ok({
        success: true,
        duration_ms: result.value.duration_ms,
        details: { selector: result.value.selector },
      });
    }

    case 'fill': {
      // Resolve selector and value variables
      const selectorResult = resolveVariables(step.selector, resolverContext);
      if (selectorResult.isErr()) {
        return selectorResult;
      }

      const valueResult = resolveVariables(step.value, resolverContext);
      if (valueResult.isErr()) {
        return valueResult;
      }

      const result = await executeFill({
        page: ctx.page,
        step: { ...step, selector: selectorResult.value },
        timeout_ms: ctx.timeout_ms,
        resolvedValue: valueResult.value,
      });

      if (result.isErr()) {
        return result;
      }

      return ok({
        success: true,
        duration_ms: result.value.duration_ms,
        details: { selector: result.value.selector },
      });
    }

    case 'wait': {
      // Resolve selector/url variables if present
      let resolvedStep = { ...step };

      if (step.for === 'selector' && step.selector) {
        const selectorResult = resolveVariables(step.selector, resolverContext);
        if (selectorResult.isErr()) {
          return selectorResult;
        }
        resolvedStep = { ...resolvedStep, selector: selectorResult.value };
      }

      if (step.for === 'url' && step.url) {
        const urlResult = resolveVariables(step.url, resolverContext);
        if (urlResult.isErr()) {
          return urlResult;
        }
        resolvedStep = { ...resolvedStep, url: urlResult.value };
      }

      const result = await executeWait({
        page: ctx.page,
        step: resolvedStep as Extract<Step, { action: 'wait' }>,
        timeout_ms: ctx.timeout_ms,
      });

      if (result.isErr()) {
        return result;
      }

      return ok({
        success: true,
        duration_ms: result.value.duration_ms,
        details: { waitType: result.value.waitType },
      });
    }

    case 'assert': {
      // Resolve selector if present
      let resolvedStep = { ...step };

      if (step.selector) {
        const selectorResult = resolveVariables(step.selector, resolverContext);
        if (selectorResult.isErr()) {
          return selectorResult;
        }
        resolvedStep = { ...resolvedStep, selector: selectorResult.value };
      }

      const result = await executeAssert({
        page: ctx.page,
        step: resolvedStep,
        timeout_ms: ctx.timeout_ms,
      });

      if (result.isErr()) {
        return result;
      }

      return ok({
        success: true,
        duration_ms: result.value.duration_ms,
        details: {
          assertionType: result.value.assertionType,
          actual: result.value.actual,
          expected: result.value.expected,
        },
      });
    }

    case 'api_call': {
      // Resolve URL variables
      const urlResult = resolveVariables(step.url, resolverContext);
      if (urlResult.isErr()) {
        return urlResult;
      }

      // Resolve body if present
      let resolvedBody = step.body;
      if (typeof step.body === 'string') {
        const bodyResult = resolveVariables(step.body, resolverContext);
        if (bodyResult.isErr()) {
          return bodyResult;
        }
        resolvedBody = bodyResult.value;
      }

      const result = await executeApiCall({
        page: ctx.page,
        context: ctx.context,
        step: { ...step, url: urlResult.value },
        appUrl: ctx.appUrl,
        timeout_ms: ctx.timeout_ms,
        resolvedBody,
        authHeaders: ctx.authHeaders,
      });

      if (result.isErr()) {
        return result;
      }

      // Store response if requested
      if (step.store_response) {
        ctx.variableStore.set(step.store_response, {
          status: result.value.status,
          body: result.value.responseBody,
          url: result.value.url,
        });
      }

      return ok({
        success: true,
        duration_ms: result.value.duration_ms,
        details: {
          url: result.value.url,
          method: result.value.method,
          status: result.value.status,
        },
      });
    }

    default: {
      return err(
        createError(
          'SCN_ACTION_INVALID',
          `Unknown action type: ${(step as { action: string }).action}`,
          { step }
        )
      );
    }
  }
}
