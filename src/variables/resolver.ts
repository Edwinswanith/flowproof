/**
 * Variable resolver for FlowProof.
 * Handles interpolation of ${...} patterns in strings.
 */

import { Result, ok, err } from '../utils/result.js';
import { createError, type FlowProofError } from '../types/errors.js';
import { isBuiltinVariable, resolveBuiltin } from './builtins.js';
import { VariableStore, resolveRuntimeVariable } from './store.js';

/**
 * Pattern to match variable references: ${...}
 */
const VARIABLE_PATTERN = /\$\{([^}]+)\}/g;

export interface ResolverContext {
  /**
   * Runtime variable store.
   */
  readonly store: VariableStore;

  /**
   * Static variables defined in scenario.
   */
  readonly staticVariables?: Record<string, string>;

  /**
   * Current date/time (for deterministic testing).
   */
  readonly now?: Date;
}

/**
 * Check if a string contains variable references.
 */
export function hasVariables(value: string): boolean {
  VARIABLE_PATTERN.lastIndex = 0;
  return VARIABLE_PATTERN.test(value);
}

/**
 * Extract all variable names from a string.
 */
export function extractVariableNames(value: string): string[] {
  const names: string[] = [];
  let match: RegExpExecArray | null;

  VARIABLE_PATTERN.lastIndex = 0;
  while ((match = VARIABLE_PATTERN.exec(value)) !== null) {
    const name = match[1];
    if (name !== undefined) {
      names.push(name);
    }
  }

  return names;
}

/**
 * Resolve a single variable reference.
 */
function resolveSingleVariable(
  name: string,
  ctx: ResolverContext
): Result<string, FlowProofError> {
  // 1. Check static variables first
  if (ctx.staticVariables && name in ctx.staticVariables) {
    const value = ctx.staticVariables[name];
    if (value !== undefined) {
      return ok(value);
    }
  }

  // 2. Check built-in variables
  if (isBuiltinVariable(name)) {
    return resolveBuiltin(name, { now: ctx.now });
  }

  // 3. Check runtime variables (var.<name>.<path>)
  if (name.startsWith('var.')) {
    return resolveRuntimeVariable(name, ctx.store);
  }

  // 4. Not found
  return err(
    createError(
      'VAR_NOT_FOUND',
      `Variable "${name}" is not defined`,
      {
        variable: name,
        availableStatic: ctx.staticVariables ? Object.keys(ctx.staticVariables) : [],
        availableRuntime: ctx.store.keys().map((k) => `var.${k}`),
        builtins: ['DATE', 'TIME', 'NOW', 'UUID', 'RANDOM:n', 'ENV:NAME'],
      }
    )
  );
}

/**
 * Resolve all variables in a string.
 */
export function resolveVariables(
  value: string,
  ctx: ResolverContext
): Result<string, FlowProofError> {
  if (!hasVariables(value)) {
    return ok(value);
  }

  let result = value;
  let match: RegExpExecArray | null;
  const errors: FlowProofError[] = [];

  // Collect all matches first to avoid issues with replacement
  const matches: Array<{ full: string; name: string }> = [];

  VARIABLE_PATTERN.lastIndex = 0;
  while ((match = VARIABLE_PATTERN.exec(value)) !== null) {
    const name = match[1];
    if (name !== undefined) {
      matches.push({ full: match[0], name });
    }
  }

  // Resolve and replace each match
  for (const { full, name } of matches) {
    const resolved = resolveSingleVariable(name, ctx);
    if (resolved.isErr()) {
      errors.push(resolved.error);
    } else {
      result = result.replace(full, resolved.value);
    }
  }

  if (errors.length > 0) {
    // Return first error
    const firstError = errors[0];
    if (firstError !== undefined) {
      return err(firstError);
    }
  }

  return ok(result);
}

/**
 * Resolve variables in an object recursively.
 */
export function resolveVariablesInObject(
  obj: unknown,
  ctx: ResolverContext
): Result<unknown, FlowProofError> {
  if (obj === null || obj === undefined) {
    return ok(obj);
  }

  if (typeof obj === 'string') {
    return resolveVariables(obj, ctx);
  }

  if (Array.isArray(obj)) {
    const resolved: unknown[] = [];
    for (const item of obj) {
      const result = resolveVariablesInObject(item, ctx);
      if (result.isErr()) {
        return result;
      }
      resolved.push(result.value);
    }
    return ok(resolved);
  }

  if (typeof obj === 'object') {
    const resolved: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(obj)) {
      const result = resolveVariablesInObject(value, ctx);
      if (result.isErr()) {
        return result;
      }
      resolved[key] = result.value;
    }
    return ok(resolved);
  }

  // Primitives pass through
  return ok(obj);
}

/**
 * Create a resolver context.
 */
export function createResolverContext(
  options?: Partial<ResolverContext>
): ResolverContext {
  return {
    store: options?.store ?? new VariableStore(),
    staticVariables: options?.staticVariables,
    now: options?.now,
  };
}

/**
 * Validate that all variables in a string can be resolved.
 * Returns list of unresolvable variable names.
 */
export function validateVariables(
  value: string,
  ctx: ResolverContext
): string[] {
  const names = extractVariableNames(value);
  const unresolvable: string[] = [];

  for (const name of names) {
    const result = resolveSingleVariable(name, ctx);
    if (result.isErr()) {
      unresolvable.push(name);
    }
  }

  return unresolvable;
}
