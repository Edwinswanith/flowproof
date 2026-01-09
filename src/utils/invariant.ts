/**
 * Runtime assertion utilities for enforcing invariants.
 * Use for conditions that should never fail in correct code.
 */

export class InvariantError extends Error {
  override readonly name = 'InvariantError' as const;

  constructor(message: string) {
    super(`Invariant violation: ${message}`);
    Object.setPrototypeOf(this, InvariantError.prototype);
  }
}

/**
 * Asserts a condition at runtime. Throws InvariantError if condition is falsy.
 * Use for conditions that indicate programmer error if violated.
 *
 * @example
 * invariant(user !== null, 'User must be authenticated');
 * // TypeScript now knows user is not null
 */
export function invariant(
  condition: unknown,
  message: string
): asserts condition {
  if (!condition) {
    throw new InvariantError(message);
  }
}

/**
 * Asserts a value is defined (not null or undefined).
 *
 * @example
 * const user = users.find(u => u.id === id);
 * assertDefined(user, `User not found: ${id}`);
 * // TypeScript now knows user is defined
 */
export function assertDefined<T>(
  value: T | null | undefined,
  message: string
): asserts value is T {
  if (value === null || value === undefined) {
    throw new InvariantError(message);
  }
}

/**
 * Assert that a code path should never be reached.
 * Useful for exhaustive switch statements.
 *
 * @example
 * switch (action.type) {
 *   case 'click': return handleClick(action);
 *   case 'fill': return handleFill(action);
 *   default: assertNever(action.type, `Unknown action type`);
 * }
 */
export function assertNever(value: never, message: string): never {
  throw new InvariantError(`${message}: ${String(value)}`);
}

/**
 * Type guard that narrows unknown to a specific type.
 * Use with Zod schemas for runtime validation.
 */
export function isOfType<T>(
  value: unknown,
  validator: (value: unknown) => value is T
): value is T {
  return validator(value);
}
