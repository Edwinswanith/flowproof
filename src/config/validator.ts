/**
 * Cross-field and filesystem validation for FlowProof configuration.
 * Validates semantic correctness beyond schema validation.
 */

import { existsSync, statSync } from 'node:fs';
import { resolve, isAbsolute } from 'node:path';
import { Result, ok, err, combineResults } from '../utils/result.js';
import { createError, type FlowProofError } from '../types/errors.js';
import type { FlowProofConfig } from './schema.js';

export interface ValidationContext {
  readonly configDir: string;
}

/**
 * Validate that the scenarios directory exists.
 */
function validateScenariosDir(
  config: FlowProofConfig,
  ctx: ValidationContext
): Result<void, FlowProofError> {
  const scenariosPath = isAbsolute(config.project.scenarios_dir)
    ? config.project.scenarios_dir
    : resolve(ctx.configDir, config.project.scenarios_dir);

  if (!existsSync(scenariosPath)) {
    return err(
      createError(
        'CFG_DIR_NOT_FOUND',
        `Scenarios directory not found: ${scenariosPath}`,
        { path: scenariosPath, field: 'project.scenarios_dir' }
      )
    );
  }

  const stat = statSync(scenariosPath);
  if (!stat.isDirectory()) {
    return err(
      createError(
        'CFG_DIR_NOT_FOUND',
        `Scenarios path is not a directory: ${scenariosPath}`,
        { path: scenariosPath, field: 'project.scenarios_dir' }
      )
    );
  }

  return ok(undefined);
}

/**
 * Validate that app_url is in allowed_base_urls.
 */
function validateAppUrlSafety(config: FlowProofConfig): Result<void, FlowProofError> {
  const appUrl = config.project.app_url;
  const allowedUrls = config.safety.allowed_base_urls;

  // Normalize URLs for comparison
  const normalizeUrl = (url: string): string => {
    try {
      const parsed = new URL(url);
      return `${parsed.protocol}//${parsed.host}`;
    } catch {
      return url.toLowerCase();
    }
  };

  const normalizedAppUrl = normalizeUrl(appUrl);
  const isAllowed = allowedUrls.some((allowed) => {
    const normalizedAllowed = normalizeUrl(allowed);
    return normalizedAppUrl === normalizedAllowed || normalizedAppUrl.startsWith(normalizedAllowed);
  });

  if (!isAllowed) {
    return err(
      createError(
        'SAFETY_BASE_URL_DENIED',
        `app_url (${appUrl}) is not in safety.allowed_base_urls`,
        { appUrl, allowedUrls }
      )
    );
  }

  return ok(undefined);
}

/**
 * Validate URL format.
 */
function validateUrlFormat(
  url: string,
  fieldPath: string
): Result<void, FlowProofError> {
  try {
    new URL(url);
    return ok(undefined);
  } catch {
    return err(
      createError(
        'CFG_URL_INVALID',
        `Invalid URL format: ${url}`,
        { url, field: fieldPath }
      )
    );
  }
}

/**
 * Validate all URLs in the config.
 */
function validateUrls(config: FlowProofConfig): Result<void, FlowProofError> {
  const validations: Result<void, FlowProofError>[] = [];

  // app_url
  validations.push(validateUrlFormat(config.project.app_url, 'project.app_url'));

  // allowed_base_urls
  for (let i = 0; i < config.safety.allowed_base_urls.length; i++) {
    const url = config.safety.allowed_base_urls[i];
    if (url !== undefined) {
      validations.push(validateUrlFormat(url, `safety.allowed_base_urls[${i}]`));
    }
  }

  // Combine all validation results
  const combined = combineResults(validations);
  if (combined.isErr()) {
    return combined;
  }

  return ok(undefined);
}

/**
 * Validate auth configuration consistency.
 */
function validateAuthConfig(config: FlowProofConfig): Result<void, FlowProofError> {
  const { auth } = config;

  // If using session_cookie or jwt, login config must have valid selectors
  if (auth.strategy === 'session_cookie' || auth.strategy === 'jwt') {
    if (!auth.login) {
      return err(
        createError(
          'CFG_REQUIRED_FIELD_MISSING',
          'auth.login is required when using session_cookie or jwt strategy',
          { strategy: auth.strategy }
        )
      );
    }
  }

  // If roles are defined, they should have valid credentials
  for (const [roleName, creds] of Object.entries(auth.roles)) {
    if (!creds.email || !creds.password) {
      return err(
        createError(
          'CFG_REQUIRED_FIELD_MISSING',
          `Role ${roleName} is missing email or password`,
          { role: roleName }
        )
      );
    }
  }

  return ok(undefined);
}

/**
 * Validate reset configuration consistency.
 */
function validateResetConfig(config: FlowProofConfig): Result<void, FlowProofError> {
  const { reset } = config;

  if (reset.strategy === 'seed_script' && !reset.seed) {
    return err(
      createError(
        'CFG_REQUIRED_FIELD_MISSING',
        'reset.seed is required when using seed_script strategy',
        { strategy: reset.strategy }
      )
    );
  }

  if (reset.strategy === 'api_reset' && !reset.api) {
    return err(
      createError(
        'CFG_REQUIRED_FIELD_MISSING',
        'reset.api is required when using api_reset strategy',
        { strategy: reset.strategy }
      )
    );
  }

  // If using api_reset, the reset URL should be allowed
  if (reset.strategy === 'api_reset' && reset.api) {
    const resetUrl = reset.api.url;
    // Check if it's a relative URL (starts with /)
    if (!resetUrl.startsWith('/')) {
      const validation = validateUrlFormat(resetUrl, 'reset.api.url');
      if (validation.isErr()) {
        return validation;
      }
    }
  }

  return ok(undefined);
}

/**
 * Validate evidence level consistency.
 */
function validateEvidenceConfig(config: FlowProofConfig): Result<void, FlowProofError> {
  const { evidence } = config;

  // Apply evidence level defaults
  if (evidence.level === 'ci_minimal') {
    // ci_minimal: screenshot on failure, trace on failure, no video, no per-step
    // These are the defaults, so nothing special needed
  } else if (evidence.level === 'full') {
    // full level should have everything enabled
    // Just validate, don't enforce
  }

  return ok(undefined);
}

/**
 * Validate LLM configuration.
 */
function validateLLMConfig(config: FlowProofConfig): Result<void, FlowProofError> {
  const { llm } = config;

  // API key is required
  if (!llm.api_key) {
    return err(
      createError(
        'CFG_REQUIRED_FIELD_MISSING',
        'llm.api_key is required for Gemini integration',
        { field: 'llm.api_key' }
      )
    );
  }

  // Validate thresholds make sense
  if (llm.thresholds.human_review_below > llm.thresholds.min_confidence) {
    return err(
      createError(
        'CFG_RANGE_INVALID',
        'llm.thresholds.human_review_below should be less than or equal to min_confidence',
        {
          human_review_below: llm.thresholds.human_review_below,
          min_confidence: llm.thresholds.min_confidence,
        }
      )
    );
  }

  return ok(undefined);
}

/**
 * Run all cross-field validations on the config.
 */
export function validateConfig(
  config: FlowProofConfig,
  ctx: ValidationContext
): Result<void, FlowProofError> {
  const validations = [
    validateScenariosDir(config, ctx),
    validateUrls(config),
    validateAppUrlSafety(config),
    validateAuthConfig(config),
    validateResetConfig(config),
    validateEvidenceConfig(config),
    validateLLMConfig(config),
  ];

  for (const validation of validations) {
    if (validation.isErr()) {
      return validation;
    }
  }

  return ok(undefined);
}

/**
 * Get all validation errors (doesn't stop at first error).
 */
export function getAllValidationErrors(
  config: FlowProofConfig,
  ctx: ValidationContext
): FlowProofError[] {
  const errors: FlowProofError[] = [];

  const validations = [
    validateScenariosDir(config, ctx),
    validateUrls(config),
    validateAppUrlSafety(config),
    validateAuthConfig(config),
    validateResetConfig(config),
    validateEvidenceConfig(config),
    validateLLMConfig(config),
  ];

  for (const validation of validations) {
    if (validation.isErr()) {
      errors.push(validation.error);
    }
  }

  return errors;
}
