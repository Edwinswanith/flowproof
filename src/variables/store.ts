/**
 * Runtime variable store for FlowProof.
 * Stores API call responses and allows path-based access.
 */

import { Result, ok, err } from '../utils/result.js';
import { createError, type FlowProofError } from '../types/errors.js';

/**
 * Variable store for runtime values.
 */
export class VariableStore {
  private readonly variables = new Map<string, unknown>();

  /**
   * Store a value under a name.
   */
  set(name: string, value: unknown): void {
    this.variables.set(name, value);
  }

  /**
   * Check if a variable exists.
   */
  has(name: string): boolean {
    return this.variables.has(name);
  }

  /**
   * Get a raw value by name.
   */
  getRaw(name: string): unknown {
    return this.variables.get(name);
  }

  /**
   * Get a value by name, returning an error if not found.
   */
  get(name: string): Result<unknown, FlowProofError> {
    if (!this.variables.has(name)) {
      return err(
        createError(
          'VAR_NOT_FOUND',
          `Variable "${name}" is not defined`,
          { variable: name, availableVariables: Array.from(this.variables.keys()) }
        )
      );
    }
    return ok(this.variables.get(name));
  }

  /**
   * Get all variable names.
   */
  keys(): string[] {
    return Array.from(this.variables.keys());
  }

  /**
   * Clear all variables.
   */
  clear(): void {
    this.variables.clear();
  }

  /**
   * Get the number of stored variables.
   */
  get size(): number {
    return this.variables.size;
  }
}

/**
 * Access a value at a path within an object.
 * Supports dot notation for objects and numeric indices for arrays.
 *
 * Examples:
 * - "body.id" accesses obj.body.id
 * - "items.0.name" accesses obj.items[0].name
 */
export function accessPath(
  obj: unknown,
  path: string
): Result<unknown, FlowProofError> {
  if (!path) {
    return ok(obj);
  }

  const parts = path.split('.');
  let current: unknown = obj;

  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    if (part === undefined) continue;

    if (current === null || current === undefined) {
      const accessedPath = parts.slice(0, i).join('.');
      return err(
        createError(
          'VAR_PATH_INVALID',
          `Cannot access "${part}" on ${current === null ? 'null' : 'undefined'} at path "${accessedPath}"`,
          { path, failedAt: part, accessedPath }
        )
      );
    }

    if (typeof current !== 'object') {
      const accessedPath = parts.slice(0, i).join('.');
      return err(
        createError(
          'VAR_PATH_INVALID',
          `Cannot access "${part}" on primitive value at path "${accessedPath}"`,
          { path, failedAt: part, accessedPath, valueType: typeof current }
        )
      );
    }

    // Check if part is a numeric index for arrays
    const isNumeric = /^\d+$/.test(part);

    if (Array.isArray(current)) {
      if (!isNumeric) {
        const accessedPath = parts.slice(0, i).join('.');
        return err(
          createError(
            'VAR_PATH_INVALID',
            `Cannot access non-numeric key "${part}" on array at path "${accessedPath}"`,
            { path, failedAt: part, accessedPath }
          )
        );
      }
      const index = parseInt(part, 10);
      if (index < 0 || index >= current.length) {
        const accessedPath = parts.slice(0, i).join('.');
        return err(
          createError(
            'VAR_PATH_INVALID',
            `Array index ${index} out of bounds at path "${accessedPath}" (array length: ${current.length})`,
            { path, failedAt: part, accessedPath, index, arrayLength: current.length }
          )
        );
      }
      current = current[index];
    } else {
      // Object access
      const record = current as Record<string, unknown>;
      if (!(part in record)) {
        const accessedPath = parts.slice(0, i).join('.');
        return err(
          createError(
            'VAR_PATH_INVALID',
            `Key "${part}" not found in object at path "${accessedPath}"`,
            { path, failedAt: part, accessedPath, availableKeys: Object.keys(record) }
          )
        );
      }
      current = record[part];
    }
  }

  return ok(current);
}

/**
 * Resolve a runtime variable reference.
 * Format: var.<name>.<path>
 *
 * Examples:
 * - "var.response.body.id"
 * - "var.users.items.0.name"
 */
export function resolveRuntimeVariable(
  reference: string,
  store: VariableStore
): Result<string, FlowProofError> {
  // Check format: must start with "var."
  if (!reference.startsWith('var.')) {
    return err(
      createError(
        'VAR_NOT_FOUND',
        `Invalid runtime variable reference: "${reference}". Must start with "var."`,
        { reference }
      )
    );
  }

  // Parse: var.<name>.<path>
  const withoutPrefix = reference.slice(4); // Remove "var."
  const dotIndex = withoutPrefix.indexOf('.');

  let varName: string;
  let path: string;

  if (dotIndex === -1) {
    varName = withoutPrefix;
    path = '';
  } else {
    varName = withoutPrefix.slice(0, dotIndex);
    path = withoutPrefix.slice(dotIndex + 1);
  }

  if (!varName) {
    return err(
      createError(
        'VAR_NOT_FOUND',
        `Invalid runtime variable reference: "${reference}". Variable name is empty.`,
        { reference }
      )
    );
  }

  // Get the variable from store
  const varResult = store.get(varName);
  if (varResult.isErr()) {
    return varResult;
  }

  // Access the path
  const pathResult = accessPath(varResult.value, path);
  if (pathResult.isErr()) {
    return pathResult;
  }

  // Convert to string
  const value = pathResult.value;
  if (value === null || value === undefined) {
    return ok('');
  }

  if (typeof value === 'string') {
    return ok(value);
  }

  if (typeof value === 'number' || typeof value === 'boolean') {
    return ok(String(value));
  }

  // For objects/arrays, JSON stringify
  return ok(JSON.stringify(value));
}

/**
 * Create a new variable store instance.
 */
export function createVariableStore(): VariableStore {
  return new VariableStore();
}
