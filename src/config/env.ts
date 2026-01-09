/**
 * Environment variable resolution for FlowProof configuration.
 * Handles ${ENV_NAME} syntax in config values.
 */

import { Result, ok, err } from '../utils/result.js';
import { createError, type FlowProofError } from '../types/errors.js';

/**
 * Pattern to match environment variable references: ${VAR_NAME}
 */
const ENV_VAR_PATTERN = /\$\{([A-Z_][A-Z0-9_]*)\}/g;

/**
 * Fields that are allowed to contain environment variable references.
 * Only credential-like fields are permitted.
 */
const ALLOWED_ENV_VAR_FIELDS = new Set([
  'password',
  'api_key',
  'token',
  'secret',
  'authorization',
  'X-Reset-Key',
]);

/**
 * Check if a field name is allowed to contain environment variables.
 */
function isAllowedEnvVarField(fieldPath: string): boolean {
  const fieldName = fieldPath.split('.').pop() ?? '';
  return ALLOWED_ENV_VAR_FIELDS.has(fieldName) || fieldPath.includes('password');
}

/**
 * Resolve a single environment variable reference.
 */
function resolveEnvVar(
  varName: string,
  fieldPath: string
): Result<string, FlowProofError> {
  const value = process.env[varName];

  if (value === undefined) {
    return err(
      createError(
        'CFG_ENV_MISSING',
        `Environment variable ${varName} is not set (referenced in ${fieldPath})`,
        { varName, fieldPath }
      )
    );
  }

  return ok(value);
}

/**
 * Resolve all environment variables in a string value.
 */
export function resolveEnvVarsInString(
  value: string,
  fieldPath: string
): Result<string, FlowProofError> {
  // Check if field is allowed to have env vars
  const hasEnvVar = ENV_VAR_PATTERN.test(value);
  ENV_VAR_PATTERN.lastIndex = 0; // Reset regex state

  if (hasEnvVar && !isAllowedEnvVarField(fieldPath)) {
    return err(
      createError(
        'CFG_ENV_MISSING',
        `Environment variable references are only allowed in credential fields (found in ${fieldPath})`,
        { fieldPath, value }
      )
    );
  }

  let result = value;
  let match: RegExpExecArray | null;
  const errors: FlowProofError[] = [];

  // Reset regex state for iteration
  ENV_VAR_PATTERN.lastIndex = 0;

  while ((match = ENV_VAR_PATTERN.exec(value)) !== null) {
    const [fullMatch, varName] = match;
    if (varName === undefined) continue;

    const resolved = resolveEnvVar(varName, fieldPath);
    if (resolved.isErr()) {
      errors.push(resolved.error);
    } else {
      result = result.replace(fullMatch, resolved.value);
    }
  }

  if (errors.length > 0) {
    // Return first error (could combine them if needed)
    const firstError = errors[0];
    if (firstError !== undefined) {
      return err(firstError);
    }
  }

  return ok(result);
}

/**
 * Recursively resolve environment variables in a configuration object.
 */
export function resolveEnvVars(
  obj: unknown,
  path: string = ''
): Result<unknown, FlowProofError> {
  if (obj === null || obj === undefined) {
    return ok(obj);
  }

  if (typeof obj === 'string') {
    return resolveEnvVarsInString(obj, path);
  }

  if (Array.isArray(obj)) {
    const resolvedArray: unknown[] = [];
    for (let i = 0; i < obj.length; i++) {
      const item = obj[i];
      const itemPath = `${path}[${i}]`;
      const resolved = resolveEnvVars(item, itemPath);
      if (resolved.isErr()) {
        return resolved;
      }
      resolvedArray.push(resolved.value);
    }
    return ok(resolvedArray);
  }

  if (typeof obj === 'object') {
    const resolvedObj: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(obj)) {
      const fieldPath = path ? `${path}.${key}` : key;
      const resolved = resolveEnvVars(value, fieldPath);
      if (resolved.isErr()) {
        return resolved;
      }
      resolvedObj[key] = resolved.value;
    }
    return ok(resolvedObj);
  }

  // Primitives other than strings pass through unchanged
  return ok(obj);
}

/**
 * Check if a value contains unresolved environment variable references.
 */
export function hasUnresolvedEnvVars(value: string): boolean {
  ENV_VAR_PATTERN.lastIndex = 0;
  return ENV_VAR_PATTERN.test(value);
}

/**
 * Extract all environment variable names from a string.
 */
export function extractEnvVarNames(value: string): string[] {
  const names: string[] = [];
  let match: RegExpExecArray | null;

  ENV_VAR_PATTERN.lastIndex = 0;
  while ((match = ENV_VAR_PATTERN.exec(value)) !== null) {
    const varName = match[1];
    if (varName !== undefined) {
      names.push(varName);
    }
  }

  return names;
}
