/**
 * Browser lifecycle management for FlowProof.
 * Handles Playwright browser launch and cleanup.
 */

import {
  chromium,
  firefox,
  webkit,
  type Browser,
  type BrowserType as PlaywrightBrowserType,
} from 'playwright';
import { Result, ok, err, tryCatchAsync } from '../utils/result.js';
import { createError, type FlowProofError } from '../types/errors.js';
import type { RunnerConfig, BrowserType } from '../config/schema.js';

/**
 * Get the Playwright browser type from config.
 */
function getBrowserType(browser: BrowserType): PlaywrightBrowserType<Browser> {
  switch (browser) {
    case 'chromium':
      return chromium;
    case 'firefox':
      return firefox;
    case 'webkit':
      return webkit;
  }
}

export interface BrowserManagerConfig {
  readonly browser: BrowserType;
  readonly headless: boolean;
}

/**
 * Browser manager for FlowProof.
 */
export class BrowserManager {
  private browser: Browser | null = null;
  private readonly config: BrowserManagerConfig;

  constructor(config: BrowserManagerConfig) {
    this.config = config;
  }

  /**
   * Create from RunnerConfig.
   */
  static fromConfig(runner: RunnerConfig): BrowserManager {
    return new BrowserManager({
      browser: runner.browser,
      headless: runner.headless,
    });
  }

  /**
   * Launch the browser.
   */
  async launch(): Promise<Result<Browser, FlowProofError>> {
    if (this.browser) {
      return ok(this.browser);
    }

    const browserType = getBrowserType(this.config.browser);

    const result = await tryCatchAsync(
      async () => {
        return browserType.launch({
          headless: this.config.headless,
        });
      },
      (error) =>
        createError(
          'NAVIGATION_FAILED',
          `Failed to launch ${this.config.browser} browser: ${error instanceof Error ? error.message : 'Unknown error'}`,
          { browser: this.config.browser, headless: this.config.headless },
          error instanceof Error ? error : undefined
        )
    );

    if (result.isOk()) {
      this.browser = result.value;
    }

    return result;
  }

  /**
   * Get the browser instance.
   */
  getBrowser(): Browser | null {
    return this.browser;
  }

  /**
   * Check if browser is launched.
   */
  isLaunched(): boolean {
    return this.browser !== null;
  }

  /**
   * Close the browser.
   */
  async close(): Promise<void> {
    if (this.browser) {
      await this.browser.close();
      this.browser = null;
    }
  }

  /**
   * Get browser version.
   */
  async getVersion(): Promise<string | null> {
    if (!this.browser) return null;
    return this.browser.version();
  }
}

/**
 * Browser instance type.
 */
export interface BrowserInstance {
  readonly browser: Browser;
  readonly browserType: BrowserType;
}

/**
 * Create a browser instance.
 */
export async function createBrowser(config: {
  browserType: BrowserType;
  headless: boolean;
}): Promise<Result<BrowserInstance, FlowProofError>> {
  const browserType = getBrowserType(config.browserType);

  const result = await tryCatchAsync(
    async () => {
      return browserType.launch({
        headless: config.headless,
      });
    },
    (error) =>
      createError(
        'NAVIGATION_FAILED',
        `Failed to launch ${config.browserType} browser: ${error instanceof Error ? error.message : 'Unknown error'}`,
        { browser: config.browserType, headless: config.headless },
        error instanceof Error ? error : undefined
      )
  );

  if (result.isErr()) {
    return result;
  }

  return ok({
    browser: result.value,
    browserType: config.browserType,
  });
}

/**
 * Close a browser instance.
 */
export async function closeBrowser(instance: BrowserInstance): Promise<void> {
  await instance.browser.close();
}
