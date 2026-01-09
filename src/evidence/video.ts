/**
 * Video recording for FlowProof.
 * Handles video capture configuration and saving.
 */

import type { BrowserContext, Page, Video } from 'playwright';
import { mkdir, rename, unlink, access } from 'node:fs/promises';
import { dirname, join, basename } from 'node:path';
import { Result, ok, err } from '../utils/result.js';
import { createError, type FlowProofError } from '../types/errors.js';
import { logger } from '../utils/logger.js';

export interface VideoConfig {
  readonly dir: string;
  readonly size?: {
    readonly width: number;
    readonly height: number;
  };
}

export interface VideoResult {
  readonly path: string;
  readonly filename: string;
  readonly timestamp: string;
}

/**
 * Get video configuration for context creation.
 */
export function getVideoContextConfig(
  outputDir: string,
  enabled: boolean,
  viewport?: { width: number; height: number }
): VideoConfig | undefined {
  if (!enabled) {
    return undefined;
  }

  const videoDir = join(outputDir, 'videos');

  return {
    dir: videoDir,
    size: viewport
      ? { width: viewport.width, height: viewport.height }
      : undefined,
  };
}

/**
 * Save and rename video file after scenario completion.
 */
export async function saveVideo(
  page: Page,
  scenarioId: string,
  outputDir: string,
  keepVideo: boolean = true
): Promise<Result<VideoResult | null, FlowProofError>> {
  const video = page.video();

  if (!video) {
    logger.debug({ scenarioId }, 'No video recording for page');
    return ok(null);
  }

  logger.debug({ scenarioId, keepVideo }, 'Saving video');

  try {
    // Get the original path
    const originalPath = await video.path();

    if (!originalPath) {
      logger.debug({ scenarioId }, 'Video path not available');
      return ok(null);
    }

    // If we don't want to keep the video, delete it
    if (!keepVideo) {
      try {
        await video.delete();
        logger.debug({ scenarioId }, 'Video discarded');
        return ok(null);
      } catch {
        // Ignore deletion errors
      }
      return ok(null);
    }

    // Generate new filename
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const filename = `${scenarioId}-video-${timestamp}.webm`;
    const newPath = join(outputDir, 'videos', filename);

    // Ensure directory exists
    await mkdir(dirname(newPath), { recursive: true });

    // Save/move the video
    await video.saveAs(newPath);

    logger.info({ scenarioId, filename }, 'Video saved');

    return ok({
      path: newPath,
      filename,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    logger.error({ error, scenarioId }, 'Failed to save video');

    return err(
      createError(
        'UNKNOWN_ERROR',
        `Failed to save video: ${error instanceof Error ? error.message : 'Unknown error'}`,
        { scenarioId },
        error instanceof Error ? error : undefined
      )
    );
  }
}

/**
 * Delete video for a page (cleanup on success).
 */
export async function deleteVideo(page: Page): Promise<void> {
  const video = page.video();

  if (!video) {
    return;
  }

  try {
    await video.delete();
    logger.debug({}, 'Video deleted');
  } catch {
    // Ignore deletion errors
  }
}
