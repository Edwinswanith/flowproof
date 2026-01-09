/**
 * Screenshot capture for FlowProof.
 * Handles capturing and storing screenshots during test execution.
 */

import type { Page } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { Result, ok, err } from '../utils/result.js';
import { createError, type FlowProofError } from '../types/errors.js';
import { logger } from '../utils/logger.js';

export interface ScreenshotOptions {
  readonly page: Page;
  readonly outputDir: string;
  readonly scenarioId: string;
  readonly stepIndex: number;
  readonly stepName: string;
  readonly type: 'step' | 'failure' | 'manual';
  readonly fullPage?: boolean;
}

export interface ScreenshotResult {
  readonly path: string;
  readonly filename: string;
  readonly size: number;
  readonly timestamp: string;
  readonly type: ScreenshotOptions['type'];
}

/**
 * Capture a screenshot from the page.
 */
export async function captureScreenshot(
  options: ScreenshotOptions
): Promise<Result<ScreenshotResult, FlowProofError>> {
  const {
    page,
    outputDir,
    scenarioId,
    stepIndex,
    stepName,
    type,
    fullPage = false,
  } = options;

  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const sanitizedStepName = stepName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 30);

  const filename = `${scenarioId}-step${String(stepIndex).padStart(2, '0')}-${type}-${sanitizedStepName}-${timestamp}.png`;
  const filepath = join(outputDir, 'screenshots', filename);

  logger.debug(
    {
      scenarioId,
      stepIndex,
      type,
      fullPage,
      filename,
    },
    'Capturing screenshot'
  );

  try {
    // Ensure directory exists
    await mkdir(dirname(filepath), { recursive: true });

    // Capture screenshot
    const buffer = await page.screenshot({
      fullPage,
      type: 'png',
    });

    // Write to file
    await writeFile(filepath, buffer);

    logger.info(
      {
        scenarioId,
        stepIndex,
        filename,
        size: buffer.length,
      },
      'Screenshot captured'
    );

    return ok({
      path: filepath,
      filename,
      size: buffer.length,
      timestamp: new Date().toISOString(),
      type,
    });
  } catch (error) {
    logger.error(
      { error, scenarioId, stepIndex, filename },
      'Failed to capture screenshot'
    );

    return err(
      createError(
        'UNKNOWN_ERROR',
        `Failed to capture screenshot: ${error instanceof Error ? error.message : 'Unknown error'}`,
        { scenarioId, stepIndex, filename },
        error instanceof Error ? error : undefined
      )
    );
  }
}

/**
 * Capture a screenshot on test failure.
 */
export async function captureFailureScreenshot(
  page: Page,
  outputDir: string,
  scenarioId: string,
  stepIndex: number,
  stepName: string
): Promise<Result<ScreenshotResult, FlowProofError>> {
  return captureScreenshot({
    page,
    outputDir,
    scenarioId,
    stepIndex,
    stepName,
    type: 'failure',
    fullPage: true, // Full page for failures
  });
}

/**
 * Capture a screenshot for a step.
 */
export async function captureStepScreenshot(
  page: Page,
  outputDir: string,
  scenarioId: string,
  stepIndex: number,
  stepName: string
): Promise<Result<ScreenshotResult, FlowProofError>> {
  return captureScreenshot({
    page,
    outputDir,
    scenarioId,
    stepIndex,
    stepName,
    type: 'step',
    fullPage: false, // Viewport only for steps
  });
}
