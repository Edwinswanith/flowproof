/**
 * Prompt template for selector hints.
 */

import type { SelectorHintPromptInput } from '../../types/llm.js';

/**
 * Build the selector hints prompt.
 */
export function buildSelectorHintPrompt(input: SelectorHintPromptInput): string {
  const visibleTextInfo = input.visibleText.length
    ? `Visible text on page:\n${input.visibleText.slice(0, 20).map((t) => `  - "${t}"`).join('\n')}`
    : 'No visible text captured.';

  return `You are an expert UI test automation engineer. Suggest alternative selectors for a failed element selection.

## Failed Selector

**Original selector:** ${input.failedSelector}
**Step name:** ${input.stepName}
**Action:** ${input.stepAction}
**Intent:** ${input.intent}
**Page URL:** ${input.pageUrl}

## Page Context

${visibleTextInfo}

## DOM Structure (partial)
\`\`\`html
${input.domSnapshot.slice(0, 3000)}${input.domSnapshot.length > 3000 ? '\n... (truncated)' : ''}
\`\`\`

## Instructions

Analyze the DOM and suggest up to 5 alternative selectors that might locate the intended element.

CRITICAL RULES:
1. ONLY suggest selectors that ACTUALLY EXIST in the provided DOM snapshot
2. Prefer data-testid selectors when available
3. Prefer unique, stable selectors over fragile ones
4. Include confidence score based on how likely the selector matches the intent
5. Explain why each selector might work

## Response Format

Respond with valid JSON matching this structure:
{
  "originalSelector": "${input.failedSelector}",
  "hints": [
    {
      "selector": "actual CSS selector from DOM",
      "confidence": 0.0-1.0,
      "explanation": "Why this selector might work",
      "selectorType": "css" | "xpath" | "data-testid"
    }
  ],
  "pageContext": "Brief description of what the page appears to show"
}

IMPORTANT: Only include selectors that can be verified in the DOM snapshot above. Do not invent selectors.`;
}

/**
 * Create prompt input from context.
 */
export function createSelectorHintInput(options: {
  failedSelector: string;
  stepName: string;
  stepAction: string;
  intent: string;
  domSnapshot: string;
  pageUrl: string;
  visibleText?: string[];
}): SelectorHintPromptInput {
  return {
    failedSelector: options.failedSelector,
    stepName: options.stepName,
    stepAction: options.stepAction,
    intent: options.intent,
    domSnapshot: options.domSnapshot,
    pageUrl: options.pageUrl,
    visibleText: options.visibleText ?? [],
  };
}
