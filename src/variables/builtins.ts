/**
 * Built-in variable generators for FlowProof.
 * Provides deterministic and runtime values for variable interpolation.
 */

import { v4 as uuidv4 } from 'uuid';
import { Result, ok, err } from '../utils/result.js';
import { createError, type FlowProofError } from '../types/errors.js';

/**
 * Generate a random alphanumeric string of specified length.
 */
function randomAlphanumeric(length: number): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let result = '';
  for (let i = 0; i < length; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

/**
 * Format date as YYYY-MM-DD.
 */
function formatDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Format time as HH:MM:SS.
 */
function formatTime(date: Date): string {
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  const seconds = String(date.getSeconds()).padStart(2, '0');
  return `${hours}:${minutes}:${seconds}`;
}

/**
 * Built-in variable definitions.
 */
export type BuiltinVariable =
  | 'DATE'
  | 'TIME'
  | 'NOW'
  | 'UUID';

/**
 * Pattern for RANDOM with length: ${RANDOM:n}
 */
const RANDOM_PATTERN = /^RANDOM:(\d+)$/;

/**
 * Pattern for ENV variable: ${ENV:NAME}
 */
const ENV_PATTERN = /^ENV:([A-Z_][A-Z0-9_]*)$/;

/**
 * Check if a variable name is a built-in.
 */
export function isBuiltinVariable(name: string): boolean {
  if (['DATE', 'TIME', 'NOW', 'UUID'].includes(name)) {
    return true;
  }
  if (RANDOM_PATTERN.test(name)) {
    return true;
  }
  if (ENV_PATTERN.test(name)) {
    return true;
  }
  return false;
}

/**
 * Resolve a built-in variable.
 */
export function resolveBuiltin(
  name: string,
  context?: { now?: Date }
): Result<string, FlowProofError> {
  const now = context?.now ?? new Date();

  switch (name) {
    case 'DATE':
      return ok(formatDate(now));

    case 'TIME':
      return ok(formatTime(now));

    case 'NOW':
      return ok(now.toISOString());

    case 'UUID':
      return ok(uuidv4());
  }

  // Check RANDOM pattern
  const randomMatch = RANDOM_PATTERN.exec(name);
  if (randomMatch) {
    const lengthStr = randomMatch[1];
    if (lengthStr !== undefined) {
      const length = parseInt(lengthStr, 10);
      if (length < 1 || length > 100) {
        return err(
          createError(
            'VAR_NOT_FOUND',
            `Invalid RANDOM length: ${length}. Must be between 1 and 100.`,
            { variable: name, length }
          )
        );
      }
      return ok(randomAlphanumeric(length));
    }
  }

  // Check ENV pattern
  const envMatch = ENV_PATTERN.exec(name);
  if (envMatch) {
    const envName = envMatch[1];
    if (envName !== undefined) {
      const value = process.env[envName];
      if (value === undefined) {
        return err(
          createError(
            'VAR_NOT_FOUND',
            `Environment variable ${envName} is not set`,
            { variable: name, envName }
          )
        );
      }
      return ok(value);
    }
  }

  return err(
    createError(
      'VAR_NOT_FOUND',
      `Unknown built-in variable: ${name}`,
      { variable: name }
    )
  );
}

/**
 * Get all built-in variable names (static ones only).
 */
export function getBuiltinVariableNames(): readonly string[] {
  return ['DATE', 'TIME', 'NOW', 'UUID', 'RANDOM:n', 'ENV:NAME'];
}

/**
 * Generate documentation for built-in variables.
 */
export function getBuiltinVariableDocs(): Record<string, string> {
  return {
    DATE: 'Current date in YYYY-MM-DD format',
    TIME: 'Current time in HH:MM:SS format',
    NOW: 'Current timestamp in ISO 8601 format',
    UUID: 'Random UUID v4',
    'RANDOM:n': 'Random alphanumeric string of n characters (1-100)',
    'ENV:NAME': 'Value of environment variable NAME',
  };
}
