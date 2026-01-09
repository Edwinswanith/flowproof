/**
 * Prompt template for error analysis.
 */

import type { ErrorAnalysisPromptInput } from '../../types/llm.js';

/**
 * Build the error analysis prompt.
 */
export function buildErrorAnalysisPrompt(input: ErrorAnalysisPromptInput): string {
  const previousStepsInfo = input.previousSteps
    .map((s, i) => `  ${i + 1}. [${s.status}] ${s.name} (${s.action})`)
    .join('\n');

  const consoleErrorsInfo = input.consoleErrors?.length
    ? `Console errors:\n${input.consoleErrors.map((e) => `  - ${e}`).join('\n')}`
    : 'No console errors captured.';

  const networkErrorsInfo = input.networkErrors?.length
    ? `Network errors:\n${input.networkErrors.map((e) => `  - ${e}`).join('\n')}`
    : 'No network errors captured.';

  const domInfo = input.domSnapshot
    ? `DOM Snapshot (relevant portion):\n\`\`\`html\n${input.domSnapshot.slice(0, 2000)}${input.domSnapshot.length > 2000 ? '\n... (truncated)' : ''}\n\`\`\``
    : 'DOM snapshot not available.';

  return `You are an expert UI test analyst. Analyze the following test failure and provide structured insights.

## Error Context

**Error Code:** ${input.errorCode}
**Error Category:** ${input.errorCategory}
**Error Message:** ${input.errorMessage}

**Failed Step:**
- Name: ${input.stepName}
- Action: ${input.action}
${input.selector ? `- Selector: ${input.selector}` : ''}
${input.url ? `- URL: ${input.url}` : ''}
${input.timeout_ms ? `- Timeout: ${input.timeout_ms}ms` : ''}

**Page URL at failure:** ${input.pageUrl}

## Previous Steps
${previousStepsInfo || 'No previous steps.'}

## Additional Context
${consoleErrorsInfo}

${networkErrorsInfo}

${domInfo}

## Instructions

Analyze this error and provide:
1. A root cause analysis with category and explanation
2. Up to 3 actionable suggestions with confidence scores
3. Flag if human review is needed

IMPORTANT RULES:
- Only reference selectors that appear in the error context or DOM snapshot
- Only reference status codes that were actually encountered
- Be conservative with confidence scores - if uncertain, use lower values
- If the root cause is unclear, set requiresHumanReview to true
- Keep explanations concise (max 500 chars) and suggestions actionable (max 300 chars)

## Response Format

Respond with valid JSON matching this structure:
{
  "confidence": 0.0-1.0,
  "rootCause": {
    "category": "SELECTOR" | "NETWORK" | "TIMING" | "APP_BUG" | "TEST_BUG",
    "explanation": "Brief explanation of the root cause",
    "relatedSelector": "optional - only if referencing a specific selector from context",
    "relatedStatusCode": optional number - only if referencing a specific HTTP status
  },
  "suggestions": [
    {
      "action": "CHECK_SELECTOR" | "ADD_WAIT" | "CHECK_NETWORK" | "FIX_APP" | "UPDATE_TEST",
      "description": "Actionable suggestion",
      "suggestedSelector": "optional - only for CHECK_SELECTOR with valid CSS selector",
      "confidence": 0.0-1.0
    }
  ],
  "requiresHumanReview": boolean
}`;
}

/**
 * Create prompt input from error context.
 */
export function createErrorAnalysisInput(options: {
  errorCode: string;
  errorMessage: string;
  errorCategory: string;
  action: string;
  stepName: string;
  selector?: string;
  url?: string;
  timeout_ms?: number;
  pageUrl: string;
  domSnapshot?: string;
  consoleErrors?: string[];
  networkErrors?: string[];
  previousSteps?: Array<{ name: string; action: string; status: string }>;
}): ErrorAnalysisPromptInput {
  return {
    errorCode: options.errorCode,
    errorMessage: options.errorMessage,
    errorCategory: options.errorCategory,
    action: options.action,
    stepName: options.stepName,
    selector: options.selector,
    url: options.url,
    timeout_ms: options.timeout_ms,
    pageUrl: options.pageUrl,
    domSnapshot: options.domSnapshot,
    consoleErrors: options.consoleErrors,
    networkErrors: options.networkErrors,
    previousSteps: options.previousSteps ?? [],
  };
}
