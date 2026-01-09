/**
 * Comprehensive error code definitions for FlowProof.
 * All errors are categorized with severity levels for proper handling.
 */

export type ErrorSeverity = 'FATAL' | 'ERROR' | 'WARNING' | 'INFO';

export type ErrorCategory =
  | 'CONFIG'
  | 'SCENARIO'
  | 'SAFETY'
  | 'RESET'
  | 'AUTH'
  | 'NAVIGATION'
  | 'NETWORK'
  | 'SELECTOR'
  | 'ACTIONABILITY'
  | 'ASSERTION'
  | 'TIMEOUT'
  | 'VARIABLE'
  | 'LLM'
  | 'UNKNOWN';

export interface ErrorCodeDefinition {
  readonly code: string;
  readonly category: ErrorCategory;
  readonly severity: ErrorSeverity;
  readonly suggestion: string;
}

/**
 * All error codes used by FlowProof.
 * Priority order for classification: SAFETY > RESET > AUTH > NETWORK > NAVIGATION > SELECTOR > ACTIONABILITY > ASSERTION > TIMEOUT > UNKNOWN
 */
export const ErrorCodes = {
  // ============ CONFIG ERRORS ============
  CFG_FILE_MISSING: {
    code: 'CFG_FILE_MISSING',
    category: 'CONFIG',
    severity: 'FATAL',
    suggestion: 'Create a flowproof.yml file in the project root.',
  },
  CFG_YAML_INVALID: {
    code: 'CFG_YAML_INVALID',
    category: 'CONFIG',
    severity: 'FATAL',
    suggestion: 'Check YAML syntax for errors.',
  },
  CFG_VERSION_UNSUPPORTED: {
    code: 'CFG_VERSION_UNSUPPORTED',
    category: 'CONFIG',
    severity: 'FATAL',
    suggestion: 'Use version: "1.0" in your config.',
  },
  CFG_REQUIRED_FIELD_MISSING: {
    code: 'CFG_REQUIRED_FIELD_MISSING',
    category: 'CONFIG',
    severity: 'FATAL',
    suggestion: 'Add the required field to your config.',
  },
  CFG_ENUM_INVALID: {
    code: 'CFG_ENUM_INVALID',
    category: 'CONFIG',
    severity: 'FATAL',
    suggestion: 'Use one of the allowed values.',
  },
  CFG_RANGE_INVALID: {
    code: 'CFG_RANGE_INVALID',
    category: 'CONFIG',
    severity: 'FATAL',
    suggestion: 'Use a value within the allowed range.',
  },
  CFG_URL_INVALID: {
    code: 'CFG_URL_INVALID',
    category: 'CONFIG',
    severity: 'FATAL',
    suggestion: 'Provide a valid URL.',
  },
  CFG_ENV_MISSING: {
    code: 'CFG_ENV_MISSING',
    category: 'CONFIG',
    severity: 'FATAL',
    suggestion: 'Set the required environment variable.',
  },
  CFG_DIR_NOT_FOUND: {
    code: 'CFG_DIR_NOT_FOUND',
    category: 'CONFIG',
    severity: 'FATAL',
    suggestion: 'Create the directory or update the path.',
  },
  CFG_UNKNOWN_FIELD: {
    code: 'CFG_UNKNOWN_FIELD',
    category: 'CONFIG',
    severity: 'FATAL',
    suggestion: 'Remove the unknown field from your config.',
  },

  // ============ SCENARIO ERRORS ============
  SCN_YAML_INVALID: {
    code: 'SCN_YAML_INVALID',
    category: 'SCENARIO',
    severity: 'FATAL',
    suggestion: 'Check YAML syntax in the scenario file.',
  },
  SCN_TOO_MANY_BLOCKS: {
    code: 'SCN_TOO_MANY_BLOCKS',
    category: 'SCENARIO',
    severity: 'FATAL',
    suggestion: 'Each markdown file can only contain one flowproof block.',
  },
  SCN_ID_INVALID: {
    code: 'SCN_ID_INVALID',
    category: 'SCENARIO',
    severity: 'FATAL',
    suggestion: 'Use format: 2-4 uppercase letters followed by 2-4 digits (e.g., BK01, AUTH123).',
  },
  SCN_ID_DUPLICATE: {
    code: 'SCN_ID_DUPLICATE',
    category: 'SCENARIO',
    severity: 'FATAL',
    suggestion: 'Each scenario must have a unique ID.',
  },
  SCN_ROLE_NOT_FOUND: {
    code: 'SCN_ROLE_NOT_FOUND',
    category: 'SCENARIO',
    severity: 'FATAL',
    suggestion: 'Define the role in auth.roles configuration.',
  },
  SCN_STEPS_EMPTY: {
    code: 'SCN_STEPS_EMPTY',
    category: 'SCENARIO',
    severity: 'FATAL',
    suggestion: 'Add at least one step to the scenario.',
  },
  SCN_ACTION_INVALID: {
    code: 'SCN_ACTION_INVALID',
    category: 'SCENARIO',
    severity: 'FATAL',
    suggestion: 'Use a valid action: goto, click, fill, wait, assert, or api_call.',
  },
  SCN_ACTION_FIELDS_MISSING: {
    code: 'SCN_ACTION_FIELDS_MISSING',
    category: 'SCENARIO',
    severity: 'FATAL',
    suggestion: 'Add the required fields for this action type.',
  },
  SCN_UNKNOWN_FIELD: {
    code: 'SCN_UNKNOWN_FIELD',
    category: 'SCENARIO',
    severity: 'FATAL',
    suggestion: 'Remove the unknown field from the scenario.',
  },

  // ============ SAFETY ERRORS ============
  SAFETY_BASE_URL_DENIED: {
    code: 'SAFETY_BASE_URL_DENIED',
    category: 'SAFETY',
    severity: 'FATAL',
    suggestion: 'Add the app URL to safety.allowed_base_urls.',
  },
  SAFETY_BLOCKED_URL: {
    code: 'SAFETY_BLOCKED_URL',
    category: 'SAFETY',
    severity: 'FATAL',
    suggestion: 'This URL is blocked by safety configuration.',
  },
  SAFETY_BLOCKED_SELECTOR: {
    code: 'SAFETY_BLOCKED_SELECTOR',
    category: 'SAFETY',
    severity: 'FATAL',
    suggestion: 'This selector is blocked by safety configuration.',
  },
  SAFETY_FORCE_FORBIDDEN: {
    code: 'SAFETY_FORCE_FORBIDDEN',
    category: 'SAFETY',
    severity: 'FATAL',
    suggestion: 'Force actions are disabled. Remove force: true or enable in config.',
  },
  SAFETY_TESTID_REQUIRED: {
    code: 'SAFETY_TESTID_REQUIRED',
    category: 'SAFETY',
    severity: 'FATAL',
    suggestion: 'Use [data-testid="..."] selectors when require_data_testid is enabled.',
  },
  SAFETY_TIMEOUT_EXCEEDED: {
    code: 'SAFETY_TIMEOUT_EXCEEDED',
    category: 'SAFETY',
    severity: 'FATAL',
    suggestion: 'Scenario exceeded maximum allowed time.',
  },

  // ============ RESET ERRORS ============
  RST_SCRIPT_FAIL: {
    code: 'RST_SCRIPT_FAIL',
    category: 'RESET',
    severity: 'ERROR',
    suggestion: 'Check reset script commands and ensure they are valid.',
  },
  RST_API_FAIL: {
    code: 'RST_API_FAIL',
    category: 'RESET',
    severity: 'ERROR',
    suggestion: 'Check reset API endpoint and ensure it is accessible.',
  },
  RESET_FAILED: {
    code: 'RESET_FAILED',
    category: 'RESET',
    severity: 'ERROR',
    suggestion: 'Check reset commands or API endpoint.',
  },
  RESET_TIMEOUT: {
    code: 'RESET_TIMEOUT',
    category: 'RESET',
    severity: 'ERROR',
    suggestion: 'Increase reset.timeout_ms or optimize reset process.',
  },

  // ============ AUTH ERRORS ============
  AUTH_ROLE_NOT_FOUND: {
    code: 'AUTH_ROLE_NOT_FOUND',
    category: 'AUTH',
    severity: 'FATAL',
    suggestion: 'Define the role in auth.roles configuration.',
  },
  AUTH_FAILED: {
    code: 'AUTH_FAILED',
    category: 'AUTH',
    severity: 'ERROR',
    suggestion: 'Authentication failed. Check credentials and auth configuration.',
  },
  AUTH_LOGIN_FAILED: {
    code: 'AUTH_LOGIN_FAILED',
    category: 'AUTH',
    severity: 'ERROR',
    suggestion: 'Check login credentials and selectors.',
  },
  AUTH_SESSION_EXPIRED: {
    code: 'AUTH_SESSION_EXPIRED',
    category: 'AUTH',
    severity: 'ERROR',
    suggestion: 'Session expired during test execution.',
  },

  // ============ NAVIGATION ERRORS ============
  NAVIGATION_FAILED: {
    code: 'NAVIGATION_FAILED',
    category: 'NAVIGATION',
    severity: 'ERROR',
    suggestion: 'Check the URL and ensure the server is running.',
  },
  NAVIGATION_TIMEOUT: {
    code: 'NAVIGATION_TIMEOUT',
    category: 'NAVIGATION',
    severity: 'ERROR',
    suggestion: 'Increase navigation timeout or check server response time.',
  },

  // ============ NETWORK ERRORS ============
  NETWORK_ERROR: {
    code: 'NETWORK_ERROR',
    category: 'NETWORK',
    severity: 'ERROR',
    suggestion: 'Check network connectivity and server availability.',
  },
  NETWORK_TIMEOUT: {
    code: 'NETWORK_TIMEOUT',
    category: 'NETWORK',
    severity: 'ERROR',
    suggestion: 'Increase timeout or check network conditions.',
  },
  API_STATUS_MISMATCH: {
    code: 'API_STATUS_MISMATCH',
    category: 'NETWORK',
    severity: 'ERROR',
    suggestion: 'API returned unexpected status code.',
  },

  // ============ SELECTOR ERRORS ============
  SELECTOR_NOT_FOUND: {
    code: 'SELECTOR_NOT_FOUND',
    category: 'SELECTOR',
    severity: 'ERROR',
    suggestion: 'Check selector syntax and ensure element exists on page.',
  },
  SELECTOR_AMBIGUOUS: {
    code: 'SELECTOR_AMBIGUOUS',
    category: 'SELECTOR',
    severity: 'ERROR',
    suggestion: 'Selector matches multiple elements. Make it more specific.',
  },
  SELECTOR_INVALID: {
    code: 'SELECTOR_INVALID',
    category: 'SELECTOR',
    severity: 'ERROR',
    suggestion: 'Check selector syntax.',
  },

  // ============ ACTIONABILITY ERRORS ============
  ACTIONABILITY_NOT_VISIBLE: {
    code: 'ACTIONABILITY_NOT_VISIBLE',
    category: 'ACTIONABILITY',
    severity: 'ERROR',
    suggestion: 'Element is not visible. Add a wait or scroll action.',
  },
  ACTIONABILITY_NOT_ENABLED: {
    code: 'ACTIONABILITY_NOT_ENABLED',
    category: 'ACTIONABILITY',
    severity: 'ERROR',
    suggestion: 'Element is disabled. Check application state.',
  },
  ACTIONABILITY_DETACHED: {
    code: 'ACTIONABILITY_DETACHED',
    category: 'ACTIONABILITY',
    severity: 'ERROR',
    suggestion: 'Element was removed from DOM. Add a wait action.',
  },
  ACTIONABILITY_INTERCEPTED: {
    code: 'ACTIONABILITY_INTERCEPTED',
    category: 'ACTIONABILITY',
    severity: 'ERROR',
    suggestion: 'Another element is blocking interaction. Check overlays or modals.',
  },

  // ============ ASSERTION ERRORS ============
  ASSERTION_FAILED: {
    code: 'ASSERTION_FAILED',
    category: 'ASSERTION',
    severity: 'ERROR',
    suggestion: 'Assertion condition was not met.',
  },
  ASSERTION_ELEMENT_NOT_FOUND: {
    code: 'ASSERTION_ELEMENT_NOT_FOUND',
    category: 'ASSERTION',
    severity: 'ERROR',
    suggestion: 'Element for assertion was not found.',
  },

  // ============ TIMEOUT ERRORS ============
  TIMEOUT_EXCEEDED: {
    code: 'TIMEOUT_EXCEEDED',
    category: 'TIMEOUT',
    severity: 'ERROR',
    suggestion: 'Operation timed out. Increase timeout or optimize application.',
  },
  STEP_TIMEOUT: {
    code: 'STEP_TIMEOUT',
    category: 'TIMEOUT',
    severity: 'ERROR',
    suggestion: 'Step exceeded maximum allowed time.',
  },

  // ============ VARIABLE ERRORS ============
  VAR_NOT_FOUND: {
    code: 'VAR_NOT_FOUND',
    category: 'VARIABLE',
    severity: 'ERROR',
    suggestion: 'Variable reference not found. Check api_call store_response.',
  },
  VAR_PATH_INVALID: {
    code: 'VAR_PATH_INVALID',
    category: 'VARIABLE',
    severity: 'ERROR',
    suggestion: 'Invalid path in variable reference.',
  },

  // ============ LLM ERRORS ============
  LLM_API_ERROR: {
    code: 'LLM_API_ERROR',
    category: 'LLM',
    severity: 'WARNING',
    suggestion: 'LLM API request failed. Check API key and quota.',
  },
  LLM_SCHEMA_VALIDATION_FAILED: {
    code: 'LLM_SCHEMA_VALIDATION_FAILED',
    category: 'LLM',
    severity: 'WARNING',
    suggestion: 'LLM response did not match expected schema.',
  },
  LLM_LOW_CONFIDENCE: {
    code: 'LLM_LOW_CONFIDENCE',
    category: 'LLM',
    severity: 'INFO',
    suggestion: 'LLM analysis has low confidence.',
  },
  LLM_REFERENCE_INVALID: {
    code: 'LLM_REFERENCE_INVALID',
    category: 'LLM',
    severity: 'WARNING',
    suggestion: 'LLM referenced non-existent element.',
  },

  // ============ UNKNOWN ERRORS ============
  UNKNOWN_ERROR: {
    code: 'UNKNOWN_ERROR',
    category: 'UNKNOWN',
    severity: 'ERROR',
    suggestion: 'An unexpected error occurred.',
  },
} as const;

export type ErrorCode = keyof typeof ErrorCodes;

/**
 * Structured error for FlowProof.
 */
export interface FlowProofError {
  readonly code: ErrorCode;
  readonly category: ErrorCategory;
  readonly severity: ErrorSeverity;
  readonly message: string;
  readonly suggestion: string;
  readonly details?: Record<string, unknown> | undefined;
  readonly originalError?: Error | undefined;
  readonly timestamp: string;
}

/**
 * Create a FlowProof error from an error code.
 */
export function createError(
  code: ErrorCode,
  message: string,
  details?: Record<string, unknown>,
  originalError?: Error
): FlowProofError {
  const definition = ErrorCodes[code];
  return {
    code,
    category: definition.category,
    severity: definition.severity,
    message,
    suggestion: definition.suggestion,
    details: details ?? undefined,
    originalError: originalError ?? undefined,
    timestamp: new Date().toISOString(),
  };
}

/**
 * Classification priority order for errors.
 */
export const CategoryPriority: Record<ErrorCategory, number> = {
  SAFETY: 0,
  RESET: 1,
  AUTH: 2,
  NETWORK: 3,
  NAVIGATION: 4,
  SELECTOR: 5,
  ACTIONABILITY: 6,
  ASSERTION: 7,
  TIMEOUT: 8,
  VARIABLE: 9,
  CONFIG: 10,
  SCENARIO: 11,
  LLM: 12,
  UNKNOWN: 13,
};
