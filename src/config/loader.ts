/**
 * Configuration loader for FlowProof.
 * Loads, parses, validates, and resolves environment variables in flowproof.yml.
 */

import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { parse as parseYaml } from 'yaml';
import { ZodError } from 'zod';
import { Result, ok, err } from '../utils/result.js';
import { createError, type FlowProofError } from '../types/errors.js';
import { FlowProofConfigSchema, type FlowProofConfig } from './schema.js';
import { resolveEnvVars } from './env.js';
import { validateConfig, type ValidationContext } from './validator.js';

const CONFIG_FILE_NAME = 'flowproof.yml';
const ALT_CONFIG_FILE_NAME = 'flowproof.yaml';

/**
 * Find the config file path starting from the given directory.
 */
function findConfigFile(startDir: string): Result<string, FlowProofError> {
  const primaryPath = resolve(startDir, CONFIG_FILE_NAME);
  const altPath = resolve(startDir, ALT_CONFIG_FILE_NAME);

  if (existsSync(primaryPath)) {
    return ok(primaryPath);
  }

  if (existsSync(altPath)) {
    return ok(altPath);
  }

  return err(
    createError(
      'CFG_FILE_MISSING',
      `Configuration file not found: ${CONFIG_FILE_NAME}`,
      { searchDir: startDir, triedPaths: [primaryPath, altPath] }
    )
  );
}

/**
 * Read and parse the YAML config file.
 */
function readConfigFile(configPath: string): Result<unknown, FlowProofError> {
  try {
    const content = readFileSync(configPath, 'utf-8');
    const parsed = parseYaml(content);
    return ok(parsed);
  } catch (error) {
    if (error instanceof Error) {
      return err(
        createError(
          'CFG_YAML_INVALID',
          `Failed to parse YAML: ${error.message}`,
          { path: configPath },
          error
        )
      );
    }
    return err(
      createError(
        'CFG_YAML_INVALID',
        'Failed to parse YAML configuration',
        { path: configPath }
      )
    );
  }
}

/**
 * Format Zod validation errors into FlowProof errors.
 */
function formatZodError(error: ZodError, configPath: string): FlowProofError {
  const firstIssue = error.issues[0];

  if (!firstIssue) {
    return createError(
      'CFG_REQUIRED_FIELD_MISSING',
      'Configuration validation failed',
      { path: configPath, issues: error.issues }
    );
  }

  const path = firstIssue.path.join('.');
  const message = firstIssue.message;

  // Map Zod error codes to FlowProof error codes
  switch (firstIssue.code) {
    case 'unrecognized_keys':
      return createError(
        'CFG_UNKNOWN_FIELD',
        `Unknown field(s) in config: ${(firstIssue as { keys: string[] }).keys.join(', ')} at ${path || 'root'}`,
        { path: configPath, field: path, keys: (firstIssue as { keys: string[] }).keys }
      );

    case 'invalid_type':
      return createError(
        'CFG_REQUIRED_FIELD_MISSING',
        `Invalid type at ${path}: expected ${(firstIssue as { expected: string }).expected}, got ${(firstIssue as { received: string }).received}`,
        { path: configPath, field: path }
      );

    case 'invalid_enum_value':
      return createError(
        'CFG_ENUM_INVALID',
        `Invalid value at ${path}: ${message}`,
        {
          path: configPath,
          field: path,
          received: (firstIssue as { received: unknown }).received,
          options: (firstIssue as { options: unknown[] }).options,
        }
      );

    case 'invalid_literal':
      return createError(
        'CFG_VERSION_UNSUPPORTED',
        `Invalid value at ${path}: expected "${(firstIssue as { expected: unknown }).expected}"`,
        { path: configPath, field: path }
      );

    case 'too_small':
    case 'too_big':
      return createError(
        'CFG_RANGE_INVALID',
        `Value out of range at ${path}: ${message}`,
        { path: configPath, field: path }
      );

    case 'invalid_string':
      if (message.includes('url')) {
        return createError(
          'CFG_URL_INVALID',
          `Invalid URL at ${path}`,
          { path: configPath, field: path }
        );
      }
      return createError(
        'CFG_REQUIRED_FIELD_MISSING',
        `Invalid string at ${path}: ${message}`,
        { path: configPath, field: path }
      );

    case 'custom':
      return createError(
        'CFG_REQUIRED_FIELD_MISSING',
        `Validation error at ${path}: ${message}`,
        { path: configPath, field: path }
      );

    default:
      return createError(
        'CFG_REQUIRED_FIELD_MISSING',
        `Validation error at ${path}: ${message}`,
        { path: configPath, field: path, issues: error.issues }
      );
  }
}

/**
 * Validate the config against the Zod schema.
 */
function validateSchema(
  rawConfig: unknown,
  configPath: string
): Result<FlowProofConfig, FlowProofError> {
  const result = FlowProofConfigSchema.safeParse(rawConfig);

  if (!result.success) {
    return err(formatZodError(result.error, configPath));
  }

  return ok(result.data);
}

export interface LoadConfigOptions {
  /**
   * Directory to start searching for config file.
   * Defaults to current working directory.
   */
  readonly startDir?: string;

  /**
   * Explicit path to config file.
   * If provided, skips file discovery.
   */
  readonly configPath?: string;

  /**
   * Skip filesystem validation (useful for testing).
   */
  readonly skipFilesystemValidation?: boolean;
}

export interface LoadConfigResult {
  readonly config: FlowProofConfig;
  readonly configPath: string;
  readonly configDir: string;
}

/**
 * Load and validate FlowProof configuration.
 *
 * @param options - Loading options
 * @returns Validated config or error
 */
export function loadConfig(
  options: LoadConfigOptions = {}
): Result<LoadConfigResult, FlowProofError> {
  const startDir = options.startDir ?? process.cwd();

  // Find or use provided config path
  const configPathResult = options.configPath
    ? ok(options.configPath)
    : findConfigFile(startDir);

  if (configPathResult.isErr()) {
    return configPathResult;
  }

  const configPath = configPathResult.value;
  const configDir = dirname(configPath);

  // Read and parse YAML
  const rawResult = readConfigFile(configPath);
  if (rawResult.isErr()) {
    return rawResult;
  }

  // Resolve environment variables
  const resolvedResult = resolveEnvVars(rawResult.value);
  if (resolvedResult.isErr()) {
    return resolvedResult;
  }

  // Validate against schema
  const schemaResult = validateSchema(resolvedResult.value, configPath);
  if (schemaResult.isErr()) {
    return schemaResult;
  }

  const config = schemaResult.value;

  // Run cross-field validation
  if (!options.skipFilesystemValidation) {
    const ctx: ValidationContext = { configDir };
    const validationResult = validateConfig(config, ctx);
    if (validationResult.isErr()) {
      return validationResult;
    }
  }

  return ok({
    config,
    configPath,
    configDir,
  });
}

/**
 * Load config from a string (useful for testing).
 */
export function loadConfigFromString(
  yamlContent: string,
  configDir: string = process.cwd()
): Result<FlowProofConfig, FlowProofError> {
  try {
    const raw = parseYaml(yamlContent);

    // Resolve environment variables
    const resolvedResult = resolveEnvVars(raw);
    if (resolvedResult.isErr()) {
      return resolvedResult;
    }

    // Validate against schema
    const schemaResult = validateSchema(resolvedResult.value, '<string>');
    if (schemaResult.isErr()) {
      return schemaResult;
    }

    return ok(schemaResult.value);
  } catch (error) {
    return err(
      createError(
        'CFG_YAML_INVALID',
        error instanceof Error ? error.message : 'Failed to parse YAML',
        {},
        error instanceof Error ? error : undefined
      )
    );
  }
}
