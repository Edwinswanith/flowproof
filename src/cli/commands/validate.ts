/**
 * Validate command for FlowProof CLI.
 */

import { resolve } from 'node:path';
import { loadConfig } from '../../config/loader.js';
import { loadScenariosSync } from '../../scenario/loader.js';
import { validateScenarios } from '../../scenario/validator.js';
import { SafetyChecker } from '../../safety/checker.js';
import {
  printHeader,
  printValidationResult,
  printError,
  printSubheader,
  Symbols,
} from '../output.js';
import type { FlowProofError } from '../../types/errors.js';

export interface ValidateOptions {
  readonly configPath?: string;
}

export interface ValidateResult {
  readonly success: boolean;
  readonly errors: readonly FlowProofError[];
  readonly scenarioCount: number;
  readonly configPath: string;
}

/**
 * Execute the validate command.
 */
export async function validate(options: ValidateOptions = {}): Promise<ValidateResult> {
  printHeader('FlowProof Validate');

  const errors: FlowProofError[] = [];

  // Load config
  console.log(`${Symbols.info} Loading configuration...`);
  const configResult = loadConfig({
    configPath: options.configPath,
  });

  if (configResult.isErr()) {
    errors.push(configResult.error);
    printValidationResult(false, options.configPath ?? 'flowproof.yml', 0, errors);
    return {
      success: false,
      errors,
      scenarioCount: 0,
      configPath: options.configPath ?? 'flowproof.yml',
    };
  }

  const { config, configPath, configDir } = configResult.value;
  console.log(`  ${Symbols.pass} Config loaded: ${configPath}`);

  // Pre-run safety check
  console.log(`${Symbols.info} Checking safety configuration...`);
  const safetyChecker = new SafetyChecker({
    safety: config.safety,
    appUrl: config.project.app_url,
  });

  const safetyResult = safetyChecker.preRunValidation();
  if (!safetyResult.passed) {
    errors.push(...safetyResult.errors);
  }

  for (const warning of safetyResult.warnings) {
    console.log(`  ${Symbols.warn} ${warning}`);
  }

  if (safetyResult.passed) {
    console.log(`  ${Symbols.pass} Safety configuration valid`);
  }

  // Load scenarios
  console.log(`${Symbols.info} Loading scenarios...`);
  const scenariosDir = resolve(configDir, config.project.scenarios_dir);
  const loadResult = loadScenariosSync({
    scenariosDir,
    baseDir: configDir,
    failFast: false,
  });

  errors.push(...loadResult.errors);

  if (loadResult.scenarios.length === 0 && loadResult.errors.length === 0) {
    console.log(`  ${Symbols.warn} No scenarios found in ${scenariosDir}`);
  } else {
    console.log(`  ${Symbols.pass} Found ${loadResult.scenarios.length} scenario(s)`);
  }

  if (loadResult.ignoredFiles.length > 0) {
    console.log(`  ${Symbols.info} Ignored ${loadResult.ignoredFiles.length} file(s) without flowproof blocks`);
  }

  // Validate scenarios
  if (loadResult.scenarios.length > 0) {
    console.log(`${Symbols.info} Validating scenarios...`);
    const scenarios = loadResult.scenarios.map((s) => s.scenario);
    const validationResult = validateScenarios(scenarios, config);

    if (validationResult.isErr()) {
      errors.push(validationResult.error);
    } else {
      console.log(`  ${Symbols.pass} All scenarios valid`);
    }

    // Validate each scenario against safety config
    for (const loaded of loadResult.scenarios) {
      const scenarioSafety = safetyChecker.validateScenario(loaded.scenario);
      if (!scenarioSafety.passed) {
        errors.push(...scenarioSafety.errors);
      }
      for (const warning of scenarioSafety.warnings) {
        console.log(`  ${Symbols.warn} ${loaded.scenario.id}: ${warning}`);
      }
    }
  }

  // Print results
  printSubheader('Validation Results');

  if (errors.length === 0) {
    console.log(`${Symbols.pass} All validations passed!`);
    console.log();
    console.log(`  Config:    ${configPath}`);
    console.log(`  Scenarios: ${loadResult.scenarios.length}`);
    console.log(`  App URL:   ${config.project.app_url}`);
    console.log(`  Browser:   ${config.runner.browser}`);
    console.log(`  LLM:       ${config.llm.model}`);
  } else {
    console.log(`${Symbols.fail} Validation failed with ${errors.length} error(s):`);
    console.log();
    for (const error of errors) {
      printError(error);
      console.log();
    }
  }

  return {
    success: errors.length === 0,
    errors,
    scenarioCount: loadResult.scenarios.length,
    configPath,
  };
}
