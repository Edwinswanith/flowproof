/**
 * Scenario loader for FlowProof.
 * Discovers and loads scenarios from markdown and YAML files.
 */

import { readFileSync } from 'node:fs';
import { resolve, relative } from 'node:path';
import { glob } from 'glob';
import { ZodError } from 'zod';
import { Result, ok, err } from '../utils/result.js';
import { createError, type FlowProofError } from '../types/errors.js';
import { ScenarioSchema, type Scenario } from './schema.js';
import {
  parseMarkdown,
  parseYamlFile,
  isMarkdownScenario,
  isYamlScenario,
  getScenarioSourceType,
} from './parser.js';

export type ScenarioSource = 'markdown' | 'yaml';

export interface LoadedScenario {
  readonly scenario: Scenario;
  readonly sourceFile: string;
  readonly sourceType: ScenarioSource;
}

export interface LoadScenariosResult {
  readonly scenarios: readonly LoadedScenario[];
  readonly errors: readonly FlowProofError[];
  readonly ignoredFiles: readonly string[];
}

/**
 * Format Zod validation errors for scenarios.
 */
function formatScenarioZodError(
  error: ZodError,
  filePath: string
): FlowProofError {
  const firstIssue = error.issues[0];

  if (!firstIssue) {
    return createError(
      'SCN_YAML_INVALID',
      'Scenario validation failed',
      { filePath, issues: error.issues }
    );
  }

  const path = firstIssue.path.join('.');
  const message = firstIssue.message;

  switch (firstIssue.code) {
    case 'unrecognized_keys':
      return createError(
        'SCN_UNKNOWN_FIELD',
        `Unknown field(s) in scenario: ${(firstIssue as { keys: string[] }).keys.join(', ')} at ${path || 'root'}`,
        { filePath, field: path, keys: (firstIssue as { keys: string[] }).keys }
      );

    case 'invalid_type':
      if (path === 'id') {
        return createError(
          'SCN_ID_INVALID',
          `Invalid scenario ID format`,
          { filePath, field: path }
        );
      }
      if (path === 'steps' || path.startsWith('steps')) {
        return createError(
          'SCN_STEPS_EMPTY',
          `Invalid steps: ${message}`,
          { filePath, field: path }
        );
      }
      return createError(
        'SCN_YAML_INVALID',
        `Invalid type at ${path}: ${message}`,
        { filePath, field: path }
      );

    case 'invalid_enum_value':
      if (path.includes('action')) {
        return createError(
          'SCN_ACTION_INVALID',
          `Invalid action at ${path}: ${message}`,
          { filePath, field: path }
        );
      }
      return createError(
        'SCN_YAML_INVALID',
        `Invalid value at ${path}: ${message}`,
        { filePath, field: path }
      );

    case 'invalid_string':
      if (path === 'id') {
        return createError(
          'SCN_ID_INVALID',
          `Invalid scenario ID: must be 2-4 uppercase letters followed by 2-4 digits`,
          { filePath, field: path }
        );
      }
      return createError(
        'SCN_YAML_INVALID',
        `Invalid string at ${path}: ${message}`,
        { filePath, field: path }
      );

    case 'too_small':
      if (path === 'steps') {
        return createError(
          'SCN_STEPS_EMPTY',
          `Scenario must have at least one step`,
          { filePath, field: path }
        );
      }
      if (path === 'name') {
        return createError(
          'SCN_YAML_INVALID',
          `Scenario name must be at least 3 characters`,
          { filePath, field: path }
        );
      }
      return createError(
        'SCN_YAML_INVALID',
        `Value too small at ${path}: ${message}`,
        { filePath, field: path }
      );

    case 'custom':
      return createError(
        'SCN_ACTION_FIELDS_MISSING',
        `Validation error at ${path}: ${message}`,
        { filePath, field: path }
      );

    default:
      return createError(
        'SCN_YAML_INVALID',
        `Validation error at ${path}: ${message}`,
        { filePath, field: path }
      );
  }
}

/**
 * Validate raw scenario data against schema.
 */
function validateScenario(
  raw: unknown,
  filePath: string
): Result<Scenario, FlowProofError> {
  const result = ScenarioSchema.safeParse(raw);

  if (!result.success) {
    return err(formatScenarioZodError(result.error, filePath));
  }

  return ok(result.data);
}

/**
 * Load a single scenario file.
 */
function loadScenarioFile(
  filePath: string
): Result<LoadedScenario | null, FlowProofError> {
  const sourceType = getScenarioSourceType(filePath);

  if (!sourceType) {
    // Not a recognized scenario file
    return ok(null);
  }

  try {
    const content = readFileSync(filePath, 'utf-8');

    if (sourceType === 'markdown') {
      const parseResult = parseMarkdown(content, filePath);
      if (parseResult.isErr()) {
        return parseResult;
      }

      const { rawYaml } = parseResult.value;
      if (rawYaml === null) {
        // No flowproof block found - file ignored
        return ok(null);
      }

      const validateResult = validateScenario(rawYaml, filePath);
      if (validateResult.isErr()) {
        return validateResult;
      }

      return ok({
        scenario: validateResult.value,
        sourceFile: filePath,
        sourceType: 'markdown',
      });
    } else {
      // YAML file
      const parseResult = parseYamlFile(content, filePath);
      if (parseResult.isErr()) {
        return parseResult;
      }

      const validateResult = validateScenario(parseResult.value, filePath);
      if (validateResult.isErr()) {
        return validateResult;
      }

      return ok({
        scenario: validateResult.value,
        sourceFile: filePath,
        sourceType: 'yaml',
      });
    }
  } catch (error) {
    return err(
      createError(
        'SCN_YAML_INVALID',
        `Failed to read scenario file: ${error instanceof Error ? error.message : 'Unknown error'}`,
        { filePath },
        error instanceof Error ? error : undefined
      )
    );
  }
}

export interface LoadScenariosOptions {
  /**
   * Directory containing scenarios.
   */
  readonly scenariosDir: string;

  /**
   * Base directory for relative path reporting.
   */
  readonly baseDir?: string;

  /**
   * Whether to stop on first error.
   */
  readonly failFast?: boolean;
}

/**
 * Load all scenarios from a directory.
 */
export async function loadScenarios(
  options: LoadScenariosOptions
): Promise<LoadScenariosResult> {
  const { scenariosDir, baseDir = scenariosDir, failFast = false } = options;

  const scenarios: LoadedScenario[] = [];
  const errors: FlowProofError[] = [];
  const ignoredFiles: string[] = [];

  // Find all potential scenario files
  const mdPattern = resolve(scenariosDir, '**/*.md');
  const yamlPattern = resolve(scenariosDir, '**/*.flowproof.{yml,yaml}');

  const mdFiles = await glob(mdPattern, { absolute: true });
  const yamlFiles = await glob(yamlPattern, { absolute: true });

  const allFiles = [...mdFiles, ...yamlFiles];

  for (const filePath of allFiles) {
    const result = loadScenarioFile(filePath);

    if (result.isErr()) {
      errors.push(result.error);
      if (failFast) {
        break;
      }
      continue;
    }

    const loaded = result.value;
    if (loaded === null) {
      // File was ignored (e.g., markdown without flowproof block)
      ignoredFiles.push(relative(baseDir, filePath));
      continue;
    }

    scenarios.push(loaded);
  }

  return {
    scenarios,
    errors,
    ignoredFiles,
  };
}

/**
 * Load scenarios synchronously (useful for CLI).
 */
export function loadScenariosSync(
  options: LoadScenariosOptions
): LoadScenariosResult {
  const { scenariosDir, baseDir = scenariosDir, failFast = false } = options;

  const scenarios: LoadedScenario[] = [];
  const errors: FlowProofError[] = [];
  const ignoredFiles: string[] = [];

  // Use glob.sync for synchronous operation
  const mdPattern = resolve(scenariosDir, '**/*.md');
  const yamlPattern = resolve(scenariosDir, '**/*.flowproof.{yml,yaml}');

  // We need to use the sync version, but glob doesn't have a named export for it
  // So we'll use a workaround with dynamic import wouldn't work in sync context
  // Let's use the globSync from the glob package
  const { globSync } = require('glob') as { globSync: typeof glob.sync };

  const mdFiles = globSync(mdPattern, { absolute: true });
  const yamlFiles = globSync(yamlPattern, { absolute: true });

  const allFiles = [...mdFiles, ...yamlFiles];

  for (const filePath of allFiles) {
    const result = loadScenarioFile(filePath);

    if (result.isErr()) {
      errors.push(result.error);
      if (failFast) {
        break;
      }
      continue;
    }

    const loaded = result.value;
    if (loaded === null) {
      ignoredFiles.push(relative(baseDir, filePath));
      continue;
    }

    scenarios.push(loaded);
  }

  return {
    scenarios,
    errors,
    ignoredFiles,
  };
}
