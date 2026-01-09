/**
 * Zod schema for LLM error analysis output.
 * Enforces structured output with validation constraints.
 */

import { z } from 'zod';

/**
 * Root cause categories for error analysis.
 */
export const LLMRootCauseCategorySchema = z.enum([
  'SELECTOR',
  'NETWORK',
  'TIMING',
  'APP_BUG',
  'TEST_BUG',
]);

/**
 * Suggestion action types.
 */
export const LLMSuggestionActionSchema = z.enum([
  'CHECK_SELECTOR',
  'ADD_WAIT',
  'CHECK_NETWORK',
  'FIX_APP',
  'UPDATE_TEST',
]);

/**
 * Root cause analysis.
 */
export const LLMRootCauseSchema = z
  .object({
    category: LLMRootCauseCategorySchema,
    explanation: z.string().max(500),
    // Must match actual selector from error context (verified post-generation)
    relatedSelector: z.string().optional(),
    // Must be valid HTTP status if provided
    relatedStatusCode: z.number().int().min(100).max(599).optional(),
  })
  .strict();

/**
 * CSS selector pattern validation.
 * Allows:
 * - Attribute selectors: [attr="value"]
 * - ID selectors: #id
 * - Class selectors: .class
 * - Tag selectors: tag
 * - Combinations with spaces, >, +, ~
 */
const SelectorPattern = /^(\[[\w-]+=["']?[^"'\]]+["']?\]|#[\w-]+|\.[\w-]+|[\w-]+)/;

/**
 * Suggestion item with confidence score.
 */
export const LLMSuggestionItemSchema = z
  .object({
    action: LLMSuggestionActionSchema,
    description: z.string().max(300),
    // If suggesting a selector, it must be syntactically valid
    suggestedSelector: z
      .string()
      .refine(
        (s) => !s || SelectorPattern.test(s),
        { message: 'Invalid selector syntax' }
      )
      .optional(),
    // Confidence for this specific suggestion (0-1)
    confidence: z.number().min(0).max(1),
  })
  .strict();

/**
 * Complete error analysis output schema.
 */
export const ErrorAnalysisOutputSchema = z
  .object({
    // Overall confidence score (0-1) - reject if below threshold
    confidence: z.number().min(0).max(1),

    // Root cause analysis
    rootCause: LLMRootCauseSchema,

    // Actionable suggestions (max 3)
    suggestions: z.array(LLMSuggestionItemSchema).max(3),

    // Flag if LLM is uncertain - triggers human review
    requiresHumanReview: z.boolean(),
  })
  .strict();

/**
 * Type exports.
 */
export type LLMRootCauseCategory = z.infer<typeof LLMRootCauseCategorySchema>;
export type LLMSuggestionAction = z.infer<typeof LLMSuggestionActionSchema>;
export type LLMRootCause = z.infer<typeof LLMRootCauseSchema>;
export type LLMSuggestionItem = z.infer<typeof LLMSuggestionItemSchema>;
export type ErrorAnalysisOutput = z.infer<typeof ErrorAnalysisOutputSchema>;

/**
 * Validate error analysis output.
 */
export function validateErrorAnalysis(
  data: unknown
): { success: true; data: ErrorAnalysisOutput } | { success: false; error: z.ZodError } {
  const result = ErrorAnalysisOutputSchema.safeParse(data);
  if (result.success) {
    return { success: true, data: result.data };
  }
  return { success: false, error: result.error };
}
