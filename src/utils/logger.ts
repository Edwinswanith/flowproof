/**
 * Structured logging with Pino.
 * All logs are JSON-formatted for machine parsing.
 */

import pino from 'pino';

export type LogLevel = 'trace' | 'debug' | 'info' | 'warn' | 'error' | 'fatal';

export interface LogContext {
  readonly scenarioId?: string;
  readonly stepIndex?: number;
  readonly stepName?: string;
  readonly action?: string;
  readonly selector?: string;
  readonly url?: string;
  readonly duration_ms?: number;
  readonly errorCode?: string;
  readonly [key: string]: unknown;
}

const logLevel = (process.env['LOG_LEVEL'] as LogLevel | undefined) ?? 'info';

const baseLogger = pino({
  level: logLevel,
  formatters: {
    level: (label: string) => ({ level: label }),
    bindings: () => ({}),
  },
  timestamp: pino.stdTimeFunctions.isoTime,
  base: {
    service: 'flowproof',
    version: '1.0.0',
  },
});

/**
 * Create a child logger with additional context.
 */
export function createLogger(context: LogContext): pino.Logger {
  return baseLogger.child(context);
}

/**
 * Main logger instance.
 */
export const logger = {
  trace: (context: LogContext, message: string): void => {
    baseLogger.trace(context, message);
  },

  debug: (context: LogContext, message: string): void => {
    baseLogger.debug(context, message);
  },

  info: (context: LogContext, message: string): void => {
    baseLogger.info(context, message);
  },

  warn: (context: LogContext, message: string): void => {
    baseLogger.warn(context, message);
  },

  error: (context: LogContext, message: string): void => {
    baseLogger.error(context, message);
  },

  fatal: (context: LogContext, message: string): void => {
    baseLogger.fatal(context, message);
  },

  /**
   * Create a scoped logger for a specific scenario.
   */
  forScenario: (scenarioId: string): ScenarioLogger => {
    return new ScenarioLogger(scenarioId);
  },
};

export class ScenarioLogger {
  private readonly childLogger: pino.Logger;

  constructor(private readonly scenarioId: string) {
    this.childLogger = baseLogger.child({ scenarioId });
  }

  stepStart(stepIndex: number, stepName: string, action: string): void {
    this.childLogger.info(
      { stepIndex, stepName, action },
      `Step ${stepIndex}: ${stepName}`
    );
  }

  stepPass(stepIndex: number, stepName: string, duration_ms: number): void {
    this.childLogger.info(
      { stepIndex, stepName, duration_ms, status: 'PASSED' },
      `Step ${stepIndex} passed in ${duration_ms}ms`
    );
  }

  stepFail(
    stepIndex: number,
    stepName: string,
    errorCode: string,
    message: string
  ): void {
    this.childLogger.error(
      { stepIndex, stepName, errorCode, status: 'FAILED' },
      `Step ${stepIndex} failed: ${message}`
    );
  }

  scenarioStart(): void {
    this.childLogger.info({}, `Scenario ${this.scenarioId} starting`);
  }

  scenarioPass(duration_ms: number): void {
    this.childLogger.info(
      { duration_ms, status: 'PASSED' },
      `Scenario ${this.scenarioId} passed in ${duration_ms}ms`
    );
  }

  scenarioFail(errorCode: string, message: string): void {
    this.childLogger.error(
      { errorCode, status: 'FAILED' },
      `Scenario ${this.scenarioId} failed: ${message}`
    );
  }

  llmAnalysis(confidence: number, suggestion: string): void {
    this.childLogger.info(
      { llm: true, confidence },
      `LLM suggestion (${Math.round(confidence * 100)}%): ${suggestion}`
    );
  }
}

export { baseLogger as rawLogger };
