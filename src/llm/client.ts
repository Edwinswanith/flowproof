/**
 * Gemini API client for FlowProof.
 * Handles communication with Google's Generative AI API.
 */

import { GoogleGenerativeAI, type GenerativeModel } from '@google/generative-ai';
import { z } from 'zod';
import { Result, ok, err } from '../utils/result.js';
import { logger } from '../utils/logger.js';
import type { LLMError, LLMClientConfig, LLMRequestOptions } from '../types/llm.js';

const DEFAULT_CONFIG: Omit<LLMClientConfig, 'apiKey'> = {
  model: 'gemini-1.5-pro',
  maxRetries: 3,
  retryDelay_ms: 1000,
  timeout_ms: 30000,
};

/**
 * Gemini API client with structured output support.
 */
export class GeminiClient {
  private readonly client: GoogleGenerativeAI;
  private readonly model: GenerativeModel;
  private readonly config: LLMClientConfig;

  constructor(apiKey: string, options?: Partial<Omit<LLMClientConfig, 'apiKey'>>) {
    this.config = {
      apiKey,
      ...DEFAULT_CONFIG,
      ...options,
    };

    this.client = new GoogleGenerativeAI(apiKey);
    this.model = this.client.getGenerativeModel({
      model: this.config.model,
      generationConfig: {
        responseMimeType: 'application/json',
        temperature: 0.1, // Low temperature for consistency
      },
    });
  }

  /**
   * Generate structured output with schema validation.
   */
  async generateStructured<T>(
    prompt: string,
    schema: z.ZodSchema<T>,
    options?: LLMRequestOptions
  ): Promise<Result<T, LLMError>> {
    let lastError: LLMError | null = null;

    for (let attempt = 0; attempt < this.config.maxRetries; attempt++) {
      if (attempt > 0) {
        // Wait before retry with exponential backoff
        const delay = this.config.retryDelay_ms * Math.pow(2, attempt - 1);
        await new Promise((resolve) => setTimeout(resolve, delay));
        logger.debug({ attempt, delay }, 'Retrying LLM request');
      }

      const result = await this.attemptGeneration(prompt, schema, options);

      if (result.isOk()) {
        return result;
      }

      lastError = result.error;

      // Don't retry non-retryable errors
      if (!lastError.retryable) {
        return result;
      }
    }

    return err(lastError ?? {
      code: 'API_ERROR',
      message: 'Max retries exceeded',
      retryable: false,
    });
  }

  /**
   * Attempt a single generation request.
   */
  private async attemptGeneration<T>(
    prompt: string,
    schema: z.ZodSchema<T>,
    options?: LLMRequestOptions
  ): Promise<Result<T, LLMError>> {
    try {
      const timeout = options?.timeout_ms ?? this.config.timeout_ms;

      // Create abort controller for timeout
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), timeout);

      try {
        const result = await this.model.generateContent(prompt);
        clearTimeout(timeoutId);

        const response = result.response;
        const text = response.text();

        if (!text) {
          return err({
            code: 'INVALID_RESPONSE',
            message: 'Empty response from LLM',
            retryable: true,
          });
        }

        // Parse JSON response
        let parsed: unknown;
        try {
          parsed = JSON.parse(text);
        } catch (parseError) {
          return err({
            code: 'INVALID_RESPONSE',
            message: `Failed to parse JSON response: ${parseError instanceof Error ? parseError.message : 'Unknown error'}`,
            raw: text,
            retryable: true,
          });
        }

        // Validate against schema
        const validated = schema.safeParse(parsed);
        if (!validated.success) {
          return err({
            code: 'SCHEMA_VALIDATION_FAILED',
            message: `Schema validation failed: ${validated.error.message}`,
            raw: text,
            retryable: false, // Schema failures are not retryable
          });
        }

        return ok(validated.data);
      } finally {
        clearTimeout(timeoutId);
      }
    } catch (error) {
      // Handle specific error types
      if (error instanceof Error) {
        if (error.name === 'AbortError') {
          return err({
            code: 'TIMEOUT',
            message: 'Request timed out',
            retryable: true,
          });
        }

        if (error.message.includes('429') || error.message.includes('rate limit')) {
          return err({
            code: 'RATE_LIMIT',
            message: 'Rate limit exceeded',
            retryable: true,
          });
        }

        if (error.message.includes('network') || error.message.includes('fetch')) {
          return err({
            code: 'NETWORK_ERROR',
            message: error.message,
            retryable: true,
          });
        }

        return err({
          code: 'API_ERROR',
          message: error.message,
          retryable: true,
        });
      }

      return err({
        code: 'API_ERROR',
        message: 'Unknown error occurred',
        retryable: true,
      });
    }
  }

  /**
   * Generate raw text response (for debugging).
   */
  async generateRaw(prompt: string): Promise<Result<string, LLMError>> {
    try {
      const result = await this.model.generateContent(prompt);
      const text = result.response.text();

      if (!text) {
        return err({
          code: 'INVALID_RESPONSE',
          message: 'Empty response from LLM',
          retryable: true,
        });
      }

      return ok(text);
    } catch (error) {
      return err({
        code: 'API_ERROR',
        message: error instanceof Error ? error.message : 'Unknown error',
        retryable: true,
      });
    }
  }

  /**
   * Check if the client is properly configured.
   */
  async healthCheck(): Promise<Result<void, LLMError>> {
    try {
      const result = await this.model.generateContent('Respond with: {"status":"ok"}');
      const text = result.response.text();

      if (!text) {
        return err({
          code: 'INVALID_RESPONSE',
          message: 'Health check failed: empty response',
          retryable: false,
        });
      }

      return ok(undefined);
    } catch (error) {
      return err({
        code: 'API_ERROR',
        message: `Health check failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
        retryable: false,
      });
    }
  }

  /**
   * Get the model name.
   */
  getModelName(): string {
    return this.config.model;
  }
}
