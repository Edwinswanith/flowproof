/**
 * Browser context management for FlowProof.
 * Handles page creation, viewport, and evidence settings.
 */

import type {
  Browser,
  BrowserContext,
  Page,
  Tracing,
} from 'playwright';
import { Result, ok, err, tryCatchAsync } from '../utils/result.js';
import { createError, type FlowProofError } from '../types/errors.js';
import type { RunnerConfig, EvidenceConfig, Viewport } from '../config/schema.js';

export interface ContextConfig {
  readonly viewport: Viewport;
  readonly timeouts: {
    readonly default_ms: number;
    readonly navigation_ms: number;
    readonly action_ms: number;
  };
  readonly evidence: EvidenceConfig;
  readonly artifactsDir: string;
  readonly scenarioId: string;
}

export interface PageContext {
  readonly context: BrowserContext;
  readonly page: Page;
  readonly tracing: Tracing;
}

/**
 * Context manager for FlowProof test execution.
 */
export class ContextManager {
  private context: BrowserContext | null = null;
  private page: Page | null = null;
  private readonly config: ContextConfig;
  private tracingStarted = false;

  constructor(config: ContextConfig) {
    this.config = config;
  }

  /**
   * Create a new browser context and page.
   */
  async create(browser: Browser): Promise<Result<PageContext, FlowProofError>> {
    const contextResult = await tryCatchAsync(
      async () => {
        const context = await browser.newContext({
          viewport: this.config.viewport,
          // Record video if enabled
          recordVideo: this.config.evidence.video.enabled
            ? {
                dir: `${this.config.artifactsDir}/${this.config.scenarioId}/video`,
                size: this.config.viewport,
              }
            : undefined,
        });

        // Set default timeouts
        context.setDefaultTimeout(this.config.timeouts.default_ms);
        context.setDefaultNavigationTimeout(this.config.timeouts.navigation_ms);

        return context;
      },
      (error) =>
        createError(
          'NAVIGATION_FAILED',
          `Failed to create browser context: ${error instanceof Error ? error.message : 'Unknown error'}`,
          {},
          error instanceof Error ? error : undefined
        )
    );

    if (contextResult.isErr()) {
      return contextResult;
    }

    this.context = contextResult.value;

    // Start tracing if enabled
    if (this.config.evidence.trace.enabled && !this.config.evidence.trace.on_failure_only) {
      await this.startTracing();
    }

    // Create page
    const pageResult = await tryCatchAsync(
      async () => {
        const page = await this.context!.newPage();
        page.setDefaultTimeout(this.config.timeouts.action_ms);
        return page;
      },
      (error) =>
        createError(
          'NAVIGATION_FAILED',
          `Failed to create page: ${error instanceof Error ? error.message : 'Unknown error'}`,
          {},
          error instanceof Error ? error : undefined
        )
    );

    if (pageResult.isErr()) {
      await this.close();
      return pageResult;
    }

    this.page = pageResult.value;

    return ok({
      context: this.context,
      page: this.page,
      tracing: this.context.tracing,
    });
  }

  /**
   * Start tracing.
   */
  async startTracing(): Promise<void> {
    if (!this.context || this.tracingStarted) return;

    await this.context.tracing.start({
      screenshots: true,
      snapshots: true,
      sources: true,
    });
    this.tracingStarted = true;
  }

  /**
   * Stop tracing and save to file.
   */
  async stopTracing(savePath: string): Promise<Result<void, FlowProofError>> {
    if (!this.context || !this.tracingStarted) {
      return ok(undefined);
    }

    return tryCatchAsync(
      async () => {
        await this.context!.tracing.stop({ path: savePath });
        this.tracingStarted = false;
      },
      (error) =>
        createError(
          'UNKNOWN_ERROR',
          `Failed to save trace: ${error instanceof Error ? error.message : 'Unknown error'}`,
          { savePath },
          error instanceof Error ? error : undefined
        )
    );
  }

  /**
   * Get the current page.
   */
  getPage(): Page | null {
    return this.page;
  }

  /**
   * Get the current context.
   */
  getContext(): BrowserContext | null {
    return this.context;
  }

  /**
   * Take a screenshot.
   */
  async takeScreenshot(savePath: string): Promise<Result<void, FlowProofError>> {
    if (!this.page) {
      return err(
        createError('UNKNOWN_ERROR', 'No page available for screenshot', {})
      );
    }

    return tryCatchAsync(
      async () => {
        await this.page!.screenshot({ path: savePath, fullPage: true });
      },
      (error) =>
        createError(
          'UNKNOWN_ERROR',
          `Failed to take screenshot: ${error instanceof Error ? error.message : 'Unknown error'}`,
          { savePath },
          error instanceof Error ? error : undefined
        )
    );
  }

  /**
   * Get page HTML content.
   */
  async getPageContent(): Promise<string | null> {
    if (!this.page) return null;
    try {
      return await this.page.content();
    } catch {
      return null;
    }
  }

  /**
   * Get current URL.
   */
  getCurrentUrl(): string {
    return this.page?.url() ?? '';
  }

  /**
   * Close context and page.
   */
  async close(): Promise<void> {
    if (this.context) {
      if (this.tracingStarted) {
        try {
          await this.context.tracing.stop();
        } catch {
          // Ignore errors when stopping tracing
        }
        this.tracingStarted = false;
      }
      await this.context.close();
      this.context = null;
      this.page = null;
    }
  }

  /**
   * Check if context is active.
   */
  isActive(): boolean {
    return this.context !== null && this.page !== null;
  }
}

/**
 * Result of creating a context.
 */
export interface ContextResult {
  readonly context: BrowserContext;
  readonly page: Page;
}

/**
 * Create a browser context and page.
 */
export async function createContext(options: {
  browser: Browser;
  viewport: Viewport;
  video?: {
    dir: string;
    size?: Viewport;
  };
}): Promise<Result<ContextResult, FlowProofError>> {
  const result = await tryCatchAsync(
    async () => {
      const context = await options.browser.newContext({
        viewport: options.viewport,
        recordVideo: options.video,
      });

      const page = await context.newPage();

      return { context, page };
    },
    (error) =>
      createError(
        'NAVIGATION_FAILED',
        `Failed to create browser context: ${error instanceof Error ? error.message : 'Unknown error'}`,
        {},
        error instanceof Error ? error : undefined
      )
  );

  return result;
}

/**
 * Close a browser context.
 */
export async function closeContext(context: BrowserContext): Promise<void> {
  await context.close();
}
