/**
 * Reset module index for FlowProof.
 * Provides a unified interface for all reset strategies.
 */

import { Result, ok, err } from '../utils/result.js';
import { createError, type FlowProofError } from '../types/errors.js';
import type { ResetConfig } from '../config/schema.js';
import { logger } from '../utils/logger.js';
import { executeSeedScript, type SeedScriptResetResult } from './seed-script.js';
import { executeAPIReset, type APIResetResult } from './api-reset.js';

export * from './seed-script.js';
export * from './api-reset.js';

/**
 * Reset result union type.
 */
export type ResetResult =
  | { strategy: 'none'; executed: false }
  | { strategy: 'seed_script'; executed: true; result: SeedScriptResetResult }
  | { strategy: 'api_reset'; executed: true; result: APIResetResult };

/**
 * Options for the reset dispatcher.
 */
export interface ResetOptions {
  readonly config: ResetConfig;
  readonly appUrl: string;
  readonly cwd?: string;
  readonly env?: Record<string, string>;
  readonly authHeaders?: Record<string, string>;
}

/**
 * Reset timing enumeration.
 */
export type ResetTiming = 'before' | 'after';

/**
 * Execute reset using the configured strategy.
 * This is the main entry point for reset operations.
 */
export async function executeReset(
  options: ResetOptions,
  timing: ResetTiming
): Promise<Result<ResetResult, FlowProofError>> {
  const { config, appUrl, cwd, env, authHeaders } = options;

  // Check if reset should run for this timing
  if (timing === 'before' && !config.before_each_scenario) {
    logger.debug({ timing }, 'Skipping reset - before_each_scenario is false');
    return ok({ strategy: 'none', executed: false });
  }

  if (timing === 'after' && !config.after_each_scenario) {
    logger.debug({ timing }, 'Skipping reset - after_each_scenario is false');
    return ok({ strategy: 'none', executed: false });
  }

  logger.info({ strategy: config.strategy, timing }, 'Starting reset');

  if (config.strategy === 'none') {
    logger.debug({}, 'No reset strategy configured');
    return ok({ strategy: 'none', executed: false });
  }

  switch (config.strategy) {
    case 'seed_script': {
      const result = await executeSeedScript({ config, cwd, env });
      if (result.isErr()) {
        return result;
      }
      return ok({
        strategy: 'seed_script',
        executed: true,
        result: result.value,
      });
    }

    case 'api_reset': {
      const result = await executeAPIReset({
        config,
        appUrl,
        additionalHeaders: authHeaders,
      });
      if (result.isErr()) {
        return result;
      }
      return ok({
        strategy: 'api_reset',
        executed: true,
        result: result.value,
      });
    }

    default: {
      const exhaustiveCheck: never = config.strategy;
      return err(
        createError('RST_SCRIPT_FAIL', `Unknown reset strategy: ${exhaustiveCheck}`, {
          strategy: config.strategy,
        })
      );
    }
  }
}

/**
 * Check if reset is configured and will execute for a given timing.
 */
export function willReset(config: ResetConfig, timing: ResetTiming): boolean {
  if (config.strategy === 'none') {
    return false;
  }

  if (timing === 'before') {
    return config.before_each_scenario;
  }

  return config.after_each_scenario;
}
