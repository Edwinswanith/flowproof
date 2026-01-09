/**
 * Seed script reset strategy for FlowProof.
 * Executes shell commands to reset database/application state.
 */

import { spawn } from 'node:child_process';
import { Result, ok, err } from '../utils/result.js';
import { createError, type FlowProofError } from '../types/errors.js';
import type { ResetConfig } from '../config/schema.js';
import { logger } from '../utils/logger.js';

export interface SeedScriptResetOptions {
  readonly config: ResetConfig;
  readonly cwd?: string;
  readonly env?: Record<string, string>;
}

export interface SeedScriptResetResult {
  readonly success: boolean;
  readonly commandsExecuted: number;
  readonly outputs: ReadonlyArray<{
    readonly command: string;
    readonly exitCode: number;
    readonly stdout: string;
    readonly stderr: string;
    readonly duration_ms: number;
  }>;
  readonly duration_ms: number;
}

/**
 * Execute seed script commands to reset state.
 */
export async function executeSeedScript(
  options: SeedScriptResetOptions
): Promise<Result<SeedScriptResetResult, FlowProofError>> {
  const { config, cwd, env } = options;
  const startTime = Date.now();

  // Validate seed config exists
  if (!config.seed) {
    return err(
      createError('RST_SCRIPT_FAIL', 'Seed configuration is required for seed_script strategy', {
        strategy: config.strategy,
      })
    );
  }

  const seedConfig = config.seed;
  const commands = seedConfig.commands;
  const timeout_ms = seedConfig.timeout_ms;

  if (commands.length === 0) {
    return err(
      createError('RST_SCRIPT_FAIL', 'No seed commands configured', {
        strategy: config.strategy,
      })
    );
  }

  logger.info(
    { commandCount: commands.length, timeout_ms },
    'Starting seed script execution'
  );

  const outputs: SeedScriptResetResult['outputs'][number][] = [];

  // Execute commands sequentially
  for (let i = 0; i < commands.length; i++) {
    const command = commands[i];
    if (!command) continue;

    logger.debug(
      { command, index: i + 1, total: commands.length },
      'Executing seed command'
    );

    const commandResult = await executeCommand(command, {
      cwd,
      env,
      timeout_ms,
    });

    outputs.push(commandResult);

    if (commandResult.exitCode !== 0) {
      const duration_ms = Date.now() - startTime;

      logger.error(
        {
          command,
          exitCode: commandResult.exitCode,
          stderr: commandResult.stderr.slice(0, 500),
          duration_ms,
        },
        'Seed command failed'
      );

      return err(
        createError(
          'RST_SCRIPT_FAIL',
          `Seed command failed with exit code ${commandResult.exitCode}: ${command}`,
          {
            command,
            exitCode: commandResult.exitCode,
            stderr: commandResult.stderr.slice(0, 1000),
            stdout: commandResult.stdout.slice(0, 1000),
            commandIndex: i,
          }
        )
      );
    }

    logger.debug(
      { command, exitCode: 0, duration_ms: commandResult.duration_ms },
      'Seed command completed'
    );
  }

  const duration_ms = Date.now() - startTime;

  logger.info(
    { commandCount: commands.length, duration_ms },
    'Seed script execution completed'
  );

  return ok({
    success: true,
    commandsExecuted: commands.length,
    outputs,
    duration_ms,
  });
}

interface CommandOptions {
  readonly cwd?: string;
  readonly env?: Record<string, string>;
  readonly timeout_ms: number;
}

interface CommandOutput {
  readonly command: string;
  readonly exitCode: number;
  readonly stdout: string;
  readonly stderr: string;
  readonly duration_ms: number;
}

/**
 * Execute a single shell command.
 */
function executeCommand(
  command: string,
  options: CommandOptions
): Promise<CommandOutput> {
  return new Promise((resolve) => {
    const startTime = Date.now();
    let stdout = '';
    let stderr = '';
    let killed = false;

    // Parse command into shell invocation
    const isWindows = process.platform === 'win32';
    const shell = isWindows ? 'cmd.exe' : '/bin/sh';
    const shellFlag = isWindows ? '/c' : '-c';

    const child = spawn(shell, [shellFlag, command], {
      cwd: options.cwd,
      env: { ...process.env, ...options.env },
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    // Set up timeout
    const timeoutHandle = setTimeout(() => {
      killed = true;
      child.kill('SIGTERM');
      // Force kill after 5 seconds if still running
      setTimeout(() => {
        if (!child.killed) {
          child.kill('SIGKILL');
        }
      }, 5000);
    }, options.timeout_ms);

    child.stdout?.on('data', (data: Buffer) => {
      stdout += data.toString();
    });

    child.stderr?.on('data', (data: Buffer) => {
      stderr += data.toString();
    });

    child.on('error', (error) => {
      clearTimeout(timeoutHandle);
      resolve({
        command,
        exitCode: 1,
        stdout,
        stderr: stderr || error.message,
        duration_ms: Date.now() - startTime,
      });
    });

    child.on('close', (code) => {
      clearTimeout(timeoutHandle);

      if (killed) {
        resolve({
          command,
          exitCode: code ?? 124, // 124 is the standard timeout exit code
          stdout,
          stderr: stderr || 'Command timed out',
          duration_ms: Date.now() - startTime,
        });
        return;
      }

      resolve({
        command,
        exitCode: code ?? 0,
        stdout,
        stderr,
        duration_ms: Date.now() - startTime,
      });
    });
  });
}
