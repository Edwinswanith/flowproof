/**
 * Playwright trace capture for FlowProof.
 * Handles starting, stopping, and storing trace files.
 */

import type { BrowserContext } from 'playwright';
import { mkdir, rename, unlink, access } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { Result, ok, err } from '../utils/result.js';
import { createError, type FlowProofError } from '../types/errors.js';
import { logger } from '../utils/logger.js';

export interface TraceOptions {
  readonly screenshots?: boolean;
  readonly snapshots?: boolean;
  readonly sources?: boolean;
}

export interface TraceResult {
  readonly path: string;
  readonly filename: string;
  readonly timestamp: string;
  readonly duration_ms?: number;
}

const DEFAULT_TRACE_OPTIONS: TraceOptions = {
  screenshots: true,
  snapshots: true,
  sources: false, // Sources can be large
};

/**
 * Trace manager for a browser context.
 */
export class TraceManager {
  private readonly context: BrowserContext;
  private readonly outputDir: string;
  private traceStartTime?: number;
  private isTracing = false;

  constructor(context: BrowserContext, outputDir: string) {
    this.context = context;
    this.outputDir = outputDir;
  }

  /**
   * Start tracing for a scenario.
   */
  async start(
    scenarioId: string,
    options: TraceOptions = {}
  ): Promise<Result<void, FlowProofError>> {
    if (this.isTracing) {
      logger.warn({ scenarioId }, 'Trace already in progress');
      return ok(undefined);
    }

    const traceOpts = { ...DEFAULT_TRACE_OPTIONS, ...options };

    logger.debug(
      { scenarioId, options: traceOpts },
      'Starting trace'
    );

    try {
      await this.context.tracing.start({
        screenshots: traceOpts.screenshots,
        snapshots: traceOpts.snapshots,
        sources: traceOpts.sources,
      });

      this.traceStartTime = Date.now();
      this.isTracing = true;

      logger.info({ scenarioId }, 'Trace started');
      return ok(undefined);
    } catch (error) {
      logger.error({ error, scenarioId }, 'Failed to start trace');

      return err(
        createError(
          'UNKNOWN_ERROR',
          `Failed to start trace: ${error instanceof Error ? error.message : 'Unknown error'}`,
          { scenarioId },
          error instanceof Error ? error : undefined
        )
      );
    }
  }

  /**
   * Stop tracing and save the trace file.
   */
  async stop(
    scenarioId: string,
    keepTrace: boolean = true
  ): Promise<Result<TraceResult | null, FlowProofError>> {
    if (!this.isTracing) {
      logger.debug({ scenarioId }, 'No trace in progress');
      return ok(null);
    }

    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const filename = `${scenarioId}-trace-${timestamp}.zip`;
    const filepath = join(this.outputDir, 'traces', filename);

    logger.debug({ scenarioId, filename, keepTrace }, 'Stopping trace');

    try {
      // Ensure directory exists
      await mkdir(dirname(filepath), { recursive: true });

      // Stop tracing
      await this.context.tracing.stop({ path: filepath });

      const duration_ms = this.traceStartTime
        ? Date.now() - this.traceStartTime
        : undefined;

      this.isTracing = false;
      this.traceStartTime = undefined;

      // If we don't want to keep the trace, delete it
      if (!keepTrace) {
        try {
          await unlink(filepath);
          logger.debug({ scenarioId, filename }, 'Trace discarded');
          return ok(null);
        } catch {
          // Ignore deletion errors
        }
      }

      logger.info({ scenarioId, filename, duration_ms }, 'Trace saved');

      return ok({
        path: filepath,
        filename,
        timestamp: new Date().toISOString(),
        duration_ms,
      });
    } catch (error) {
      this.isTracing = false;
      this.traceStartTime = undefined;

      logger.error({ error, scenarioId, filename }, 'Failed to stop trace');

      return err(
        createError(
          'UNKNOWN_ERROR',
          `Failed to stop trace: ${error instanceof Error ? error.message : 'Unknown error'}`,
          { scenarioId, filename },
          error instanceof Error ? error : undefined
        )
      );
    }
  }

  /**
   * Check if tracing is active.
   */
  isActive(): boolean {
    return this.isTracing;
  }

  /**
   * Get trace duration so far.
   */
  getDuration(): number | undefined {
    if (!this.isTracing || !this.traceStartTime) {
      return undefined;
    }
    return Date.now() - this.traceStartTime;
  }
}

/**
 * Create a trace manager for a browser context.
 */
export function createTraceManager(
  context: BrowserContext,
  outputDir: string
): TraceManager {
  return new TraceManager(context, outputDir);
}
