/**
 * Evidence collector for FlowProof.
 * Orchestrates collection of screenshots, traces, and videos.
 */

import type { Page, BrowserContext } from 'playwright';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { Result, ok, err } from '../utils/result.js';
import { createError, type FlowProofError } from '../types/errors.js';
import { logger } from '../utils/logger.js';
import type { EvidenceConfig } from '../config/schema.js';
import {
  captureScreenshot,
  captureFailureScreenshot,
  type ScreenshotResult,
} from './screenshot.js';
import {
  TraceManager,
  createTraceManager,
  type TraceResult,
} from './trace.js';
import { saveVideo, deleteVideo, type VideoResult } from './video.js';

export interface CollectorConfig {
  readonly outputDir: string;
  readonly evidence: EvidenceConfig;
  readonly scenarioId: string;
}

export interface EvidenceArtifacts {
  readonly screenshots: ScreenshotResult[];
  readonly trace?: TraceResult;
  readonly video?: VideoResult;
}

export interface StepEvidence {
  readonly screenshot?: ScreenshotResult;
}

/**
 * Evidence collector for a scenario run.
 */
export class EvidenceCollector {
  private readonly config: CollectorConfig;
  private readonly traceManager: TraceManager;
  private screenshots: ScreenshotResult[] = [];
  private trace?: TraceResult;
  private video?: VideoResult;
  private hasFailed = false;

  constructor(
    context: BrowserContext,
    config: CollectorConfig
  ) {
    this.config = config;
    this.traceManager = createTraceManager(context, config.outputDir);
  }

  /**
   * Initialize evidence collection for a scenario.
   */
  async initialize(): Promise<Result<void, FlowProofError>> {
    const { evidence, scenarioId, outputDir } = this.config;

    // Ensure output directories exist
    try {
      await mkdir(join(outputDir, 'screenshots'), { recursive: true });
      await mkdir(join(outputDir, 'traces'), { recursive: true });
      await mkdir(join(outputDir, 'videos'), { recursive: true });
    } catch (error) {
      return err(
        createError(
          'CFG_DIR_NOT_FOUND',
          `Failed to create evidence directories: ${error instanceof Error ? error.message : 'Unknown error'}`,
          { outputDir },
          error instanceof Error ? error : undefined
        )
      );
    }

    // Start trace if enabled
    if (evidence.trace.enabled) {
      const traceResult = await this.traceManager.start(scenarioId);
      if (traceResult.isErr()) {
        logger.warn({ error: traceResult.error }, 'Failed to start trace');
        // Don't fail the whole run for trace errors
      }
    }

    logger.debug(
      {
        scenarioId,
        level: evidence.level,
        traceEnabled: evidence.trace.enabled,
        videoEnabled: evidence.video.enabled,
        screenshotOnFailure: evidence.screenshots.on_failure,
        screenshotOnEachStep: evidence.screenshots.on_each_step,
      },
      'Evidence collector initialized'
    );

    return ok(undefined);
  }

  /**
   * Capture evidence for a step completion.
   */
  async onStepComplete(
    page: Page,
    stepIndex: number,
    stepName: string
  ): Promise<StepEvidence> {
    const { evidence, outputDir, scenarioId } = this.config;
    const stepEvidence: StepEvidence = {};

    // Capture screenshot if configured for each step
    if (evidence.screenshots.on_each_step) {
      const result = await captureScreenshot({
        page,
        outputDir,
        scenarioId,
        stepIndex,
        stepName,
        type: 'step',
      });

      if (result.isOk()) {
        this.screenshots.push(result.value);
        return { screenshot: result.value };
      } else {
        logger.warn({ error: result.error }, 'Failed to capture step screenshot');
      }
    }

    return stepEvidence;
  }

  /**
   * Capture evidence for a step failure.
   */
  async onStepFailed(
    page: Page,
    stepIndex: number,
    stepName: string
  ): Promise<StepEvidence> {
    const { evidence, outputDir, scenarioId } = this.config;
    this.hasFailed = true;

    const stepEvidence: StepEvidence = {};

    // Capture failure screenshot
    if (evidence.screenshots.on_failure) {
      const result = await captureFailureScreenshot(
        page,
        outputDir,
        scenarioId,
        stepIndex,
        stepName
      );

      if (result.isOk()) {
        this.screenshots.push(result.value);
        return { screenshot: result.value };
      } else {
        logger.warn({ error: result.error }, 'Failed to capture failure screenshot');
      }
    }

    return stepEvidence;
  }

  /**
   * Finalize evidence collection after scenario completes.
   */
  async finalize(page: Page): Promise<EvidenceArtifacts> {
    const { evidence, scenarioId, outputDir } = this.config;

    // Stop trace
    if (this.traceManager.isActive()) {
      const keepTrace = !evidence.trace.on_failure_only || this.hasFailed;
      const traceResult = await this.traceManager.stop(scenarioId, keepTrace);

      if (traceResult.isOk() && traceResult.value) {
        this.trace = traceResult.value;
      }
    }

    // Save video if enabled
    if (evidence.video.enabled) {
      const keepVideo = this.hasFailed || evidence.level === 'full';
      const videoResult = await saveVideo(page, scenarioId, outputDir, keepVideo);

      if (videoResult.isOk() && videoResult.value) {
        this.video = videoResult.value;
      }
    }

    logger.info(
      {
        scenarioId,
        screenshotCount: this.screenshots.length,
        hasTrace: !!this.trace,
        hasVideo: !!this.video,
      },
      'Evidence collection finalized'
    );

    return {
      screenshots: this.screenshots,
      trace: this.trace,
      video: this.video,
    };
  }

  /**
   * Get current evidence artifacts (without finalizing).
   */
  getArtifacts(): EvidenceArtifacts {
    return {
      screenshots: [...this.screenshots],
      trace: this.trace,
      video: this.video,
    };
  }

  /**
   * Check if any failures have occurred.
   */
  hasFailure(): boolean {
    return this.hasFailed;
  }

  /**
   * Mark the scenario as failed.
   */
  markFailed(): void {
    this.hasFailed = true;
  }
}

/**
 * Create an evidence collector for a scenario.
 */
export function createEvidenceCollector(
  context: BrowserContext,
  outputDir: string,
  evidence: EvidenceConfig,
  scenarioId: string
): EvidenceCollector {
  return new EvidenceCollector(context, {
    outputDir,
    evidence,
    scenarioId,
  });
}

/**
 * Determine if video recording should be enabled for context creation.
 */
export function shouldRecordVideo(evidence: EvidenceConfig): boolean {
  return evidence.video.enabled;
}

/**
 * Get evidence level description.
 */
export function getEvidenceLevelDescription(
  level: EvidenceConfig['level']
): string {
  switch (level) {
    case 'ci_minimal':
      return 'Screenshots on failure only, traces on failure';
    case 'balanced':
      return 'Screenshots on failure, traces always';
    case 'full':
      return 'Screenshots on each step, traces and video always';
    default:
      return 'Unknown evidence level';
  }
}
