/**
 * Zod schema for LLM selector hints output.
 * Used when suggesting alternative selectors for failed actions.
 */

import { z } from 'zod';

/**
 * Selector type classification.
 */
export const SelectorTypeSchema = z.enum(['css', 'xpath', 'data-testid']);

/**
 * Individual selector hint.
 */
export const LLMSelectorHintItemSchema = z
  .object({
    // The suggested selector string
    selector: z.string().min(1).max(500),

    // Confidence score (0-1)
    confidence: z.number().min(0).max(1),

    // Explanation of why this selector might work
    explanation: z.string().max(300),

    // Type of selector
    selectorType: SelectorTypeSchema,
  })
  .strict();

/**
 * Complete selector hints output schema.
 */
export const SelectorHintsOutputSchema = z
  .object({
    // The original selector that failed
    originalSelector: z.string(),

    // Suggested alternative selectors (max 5)
    hints: z.array(LLMSelectorHintItemSchema).max(5),

    // Brief description of the page context
    pageContext: z.string().max(500),
  })
  .strict();

/**
 * Type exports.
 */
export type SelectorType = z.infer<typeof SelectorTypeSchema>;
export type LLMSelectorHintItem = z.infer<typeof LLMSelectorHintItemSchema>;
export type SelectorHintsOutput = z.infer<typeof SelectorHintsOutputSchema>;

/**
 * Validate selector hints output.
 */
export function validateSelectorHints(
  data: unknown
): { success: true; data: SelectorHintsOutput } | { success: false; error: z.ZodError } {
  const result = SelectorHintsOutputSchema.safeParse(data);
  if (result.success) {
    return { success: true, data: result.data };
  }
  return { success: false, error: result.error };
}
