/**
 * Console output formatting for FlowProof CLI.
 */

import chalk from 'chalk';
import type { FlowProofError } from '../types/errors.js';
import type { ScenarioResult, StepResult, RunSummary } from '../types/result.js';

/**
 * Status symbols.
 */
export const Symbols = {
  pass: chalk.green('✓'),
  fail: chalk.red('✗'),
  skip: chalk.yellow('○'),
  info: chalk.blue('ℹ'),
  warn: chalk.yellow('⚠'),
  error: chalk.red('✖'),
  ai: chalk.magenta('🤖'),
} as const;

/**
 * Print a header.
 */
export function printHeader(text: string): void {
  console.log();
  console.log(chalk.bold.cyan('═'.repeat(60)));
  console.log(chalk.bold.cyan(`  ${text}`));
  console.log(chalk.bold.cyan('═'.repeat(60)));
  console.log();
}

/**
 * Print a subheader.
 */
export function printSubheader(text: string): void {
  console.log();
  console.log(chalk.bold(`  ${text}`));
  console.log(chalk.gray('  ' + '─'.repeat(40)));
}

/**
 * Print validation result.
 */
export function printValidationResult(
  passed: boolean,
  configPath: string,
  scenarioCount: number,
  errors: readonly FlowProofError[]
): void {
  if (passed) {
    console.log(`${Symbols.pass} Configuration valid: ${chalk.cyan(configPath)}`);
    console.log(`${Symbols.pass} Found ${chalk.cyan(scenarioCount)} scenario(s)`);
  } else {
    console.log(`${Symbols.fail} Validation failed`);
    console.log();
    for (const error of errors) {
      printError(error);
    }
  }
}

/**
 * Print an error.
 */
export function printError(error: FlowProofError): void {
  console.log(`${Symbols.error} ${chalk.red(error.code)}: ${error.message}`);
  console.log(`  ${chalk.gray('Suggestion:')} ${error.suggestion}`);
  if (error.details) {
    console.log(`  ${chalk.gray('Details:')} ${JSON.stringify(error.details)}`);
  }
}

/**
 * Print scenario start.
 */
export function printScenarioStart(id: string, name: string): void {
  console.log();
  console.log(chalk.bold(`▶ ${id}: ${name}`));
}

/**
 * Print step result.
 */
export function printStepResult(
  indexOrStep: number | StepResult,
  name?: string,
  status?: 'passed' | 'failed' | 'skipped',
  duration_ms?: number
): void {
  if (typeof indexOrStep === 'object') {
    // Original signature for backward compatibility
    const step = indexOrStep;
    const symbol = step.status === 'PASSED' ? Symbols.pass
      : step.status === 'FAILED' ? Symbols.fail
      : Symbols.skip;

    const duration = chalk.gray(`(${step.duration_ms}ms)`);
    console.log(`  ${symbol} ${step.name} ${duration}`);

    if (step.error) {
      console.log(`    ${chalk.red(step.error.message)}`);
      console.log(`    ${chalk.gray('Suggestion:')} ${step.error.suggestion}`);
    }
  } else {
    // New signature for run command
    const symbol = status === 'passed' ? Symbols.pass
      : status === 'failed' ? Symbols.fail
      : Symbols.skip;

    const duration = chalk.gray(`(${duration_ms ?? 0}ms)`);
    console.log(`    ${symbol} Step ${indexOrStep}: ${name} ${duration}`);
  }
}

/**
 * Print scenario result.
 */
export function printScenarioResult(
  resultOrStatus: ScenarioResult | 'passed' | 'failed' | 'skipped',
  duration_ms?: number
): void {
  if (typeof resultOrStatus === 'object') {
    // Original signature for backward compatibility
    const result = resultOrStatus;
    const symbol = result.status === 'PASSED' ? Symbols.pass
      : result.status === 'FAILED' ? Symbols.fail
      : Symbols.skip;

    const statusText = result.status === 'PASSED'
      ? chalk.green('PASSED')
      : result.status === 'FAILED'
      ? chalk.red('FAILED')
      : chalk.yellow('SKIPPED');

    const duration = chalk.gray(`(${result.duration_ms}ms)`);
    console.log();
    console.log(`${symbol} ${result.id}: ${statusText} ${duration}`);
  } else {
    // New signature for run command
    const status = resultOrStatus;
    const symbol = status === 'passed' ? Symbols.pass
      : status === 'failed' ? Symbols.fail
      : Symbols.skip;

    const statusText = status === 'passed'
      ? chalk.green('PASSED')
      : status === 'failed'
      ? chalk.red('FAILED')
      : chalk.yellow('SKIPPED');

    const duration = chalk.gray(`(${duration_ms ?? 0}ms)`);
    console.log(`  ${symbol} Result: ${statusText} ${duration}`);
  }
}

/**
 * Print run summary.
 */
export function printRunSummary(summary: RunSummary): void {
  printSubheader('Summary');

  const passRate = summary.total > 0
    ? ((summary.passed / summary.total) * 100).toFixed(1)
    : '0';

  console.log(`  Total:   ${summary.total}`);
  console.log(`  Passed:  ${chalk.green(summary.passed)}`);
  console.log(`  Failed:  ${summary.failed > 0 ? chalk.red(summary.failed) : summary.failed}`);
  console.log(`  Skipped: ${chalk.yellow(summary.skipped)}`);
  console.log();
  console.log(`  Pass rate: ${passRate}%`);
  console.log(`  Duration:  ${(summary.duration_ms / 1000).toFixed(2)}s`);
}

/**
 * Print AI analysis.
 */
export function printAIAnalysis(
  confidence: number,
  explanation: string,
  suggestions: Array<{ description: string; confidence: number }>
): void {
  const confidencePercent = Math.round(confidence * 100);
  const confidenceColor = confidence >= 0.7 ? chalk.green
    : confidence >= 0.5 ? chalk.yellow
    : chalk.red;

  console.log();
  console.log(chalk.magenta('┌─────────────────────────────────────────────────────────────┐'));
  console.log(chalk.magenta(`│ ${Symbols.ai} AI Analysis (Confidence: ${confidenceColor(confidencePercent + '%')})                         │`));
  console.log(chalk.magenta('├─────────────────────────────────────────────────────────────┤'));
  console.log(chalk.magenta('│') + ` ${explanation.slice(0, 57)}...` + chalk.magenta(' │'));
  console.log(chalk.magenta('├─────────────────────────────────────────────────────────────┤'));
  console.log(chalk.magenta('│') + ` 💡 Suggestions:` + ' '.repeat(43) + chalk.magenta('│'));

  for (let i = 0; i < suggestions.length && i < 3; i++) {
    const s = suggestions[i]!;
    const sConfidence = Math.round(s.confidence * 100);
    console.log(chalk.magenta('│') + `   ${i + 1}. [${sConfidence}%] ${s.description.slice(0, 45)}` + chalk.magenta(' │'));
  }

  console.log(chalk.magenta('├─────────────────────────────────────────────────────────────┤'));
  console.log(chalk.magenta('│') + chalk.yellow(' ⚠️  These are AI-generated suggestions. Verify before use. ') + chalk.magenta('│'));
  console.log(chalk.magenta('└─────────────────────────────────────────────────────────────┘'));
}

/**
 * Print progress bar.
 */
export function printProgress(current: number, total: number, label: string): void {
  const width = 30;
  const percent = total > 0 ? current / total : 0;
  const filled = Math.round(width * percent);
  const empty = width - filled;

  const bar = chalk.green('█'.repeat(filled)) + chalk.gray('░'.repeat(empty));
  const percentText = `${Math.round(percent * 100)}%`;

  process.stdout.write(`\r  ${bar} ${percentText} ${label}`);

  if (current === total) {
    console.log();
  }
}

/**
 * Clear current line.
 */
export function clearLine(): void {
  process.stdout.write('\r' + ' '.repeat(80) + '\r');
}
