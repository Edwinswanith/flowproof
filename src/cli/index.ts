#!/usr/bin/env node
/**
 * FlowProof CLI entry point.
 */

import { Command } from 'commander';
import { validate } from './commands/validate.js';
import { run } from './commands/run.js';

const program = new Command();

program
  .name('flowproof')
  .description('Production-grade UI testing framework with Gemini-powered analysis')
  .version('1.0.0');

program
  .command('validate')
  .description('Validate configuration and scenarios')
  .option('-c, --config <path>', 'Path to flowproof.yml')
  .action(async (options) => {
    const result = await validate({
      configPath: options.config,
    });
    process.exit(result.success ? 0 : 1);
  });

program
  .command('run')
  .description('Run test scenarios')
  .option('-c, --config <path>', 'Path to flowproof.yml')
  .option('-t, --tags <tags...>', 'Run scenarios with specific tags')
  .option('-s, --scenario <id>', 'Run a specific scenario by ID')
  .option('--headed', 'Run in headed mode (show browser)')
  .action(async (options) => {
    const result = await run({
      configPath: options.config,
      tags: options.tags,
      scenario: options.scenario,
      headless: !options.headed,
    });

    // Exit codes per PRD:
    // 0: all passed
    // 1: validation error
    // 2: at least one scenario failed
    // 3: safety gate denied execution
    if (result.errors.some(e => e.category === 'SAFETY')) {
      process.exit(3);
    } else if (result.summary.failed > 0) {
      process.exit(2);
    } else if (!result.success) {
      process.exit(1);
    } else {
      process.exit(0);
    }
  });

program.parse();
