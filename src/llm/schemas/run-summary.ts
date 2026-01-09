/**
 * Zod schema for LLM run summary output.
 * Used for generating human-readable test run summaries.
 */

import { z } from 'zod';

/**
 * Complete run summary output schema.
 */
export const RunSummaryOutputSchema = z
  .object({
    // High-level overview of the test run (1-3 sentences)
    overview: z.string().min(10).max(500),

    // Key findings from the run (max 5)
    keyFindings: z.array(z.string().max(200)).max(5),

    // Actionable recommendations (max 5)
    recommendations: z.array(z.string().max(200)).max(5),

    // Overall confidence in the summary
    confidence: z.number().min(0).max(1),

    // Critical issues that need immediate attention
    criticalIssues: z.array(z.string().max(200)).max(3),
  })
  .strict();

/**
 * Type exports.
 */
export type RunSummaryOutput = z.infer<typeof RunSummaryOutputSchema>;

/**
 * Validate run summary output.
 */
export function validateRunSummary(
  data: unknown
): { success: true; data: RunSummaryOutput } | { success: false; error: z.ZodError } {
  const result = RunSummaryOutputSchema.safeParse(data);
  if (result.success) {
    return { success: true, data: result.data };
  }
  return { success: false, error: result.error };
}
