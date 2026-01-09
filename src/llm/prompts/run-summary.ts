/**
 * Prompt template for run summaries.
 */

import type { RunSummaryPromptInput } from '../../types/llm.js';

/**
 * Build the run summary prompt.
 */
export function buildRunSummaryPrompt(input: RunSummaryPromptInput): string {
  const failuresInfo = input.failures.length
    ? input.failures
        .map(
          (f) =>
            `  - **${f.scenarioId}** (${f.scenarioName}): ${f.errorCode} at step "${f.stepName}"\n    ${f.errorMessage}`
        )
        .join('\n')
    : 'No failures.';

  const passRate = input.totalScenarios > 0
    ? ((input.passedScenarios / input.totalScenarios) * 100).toFixed(1)
    : '0';

  const durationStr = input.duration_ms > 60000
    ? `${(input.duration_ms / 60000).toFixed(1)} minutes`
    : `${(input.duration_ms / 1000).toFixed(1)} seconds`;

  return `You are an expert QA analyst. Summarize the following test run results for a human reader.

## Test Run Statistics

- **Total scenarios:** ${input.totalScenarios}
- **Passed:** ${input.passedScenarios}
- **Failed:** ${input.failedScenarios}
- **Skipped:** ${input.skippedScenarios}
- **Pass rate:** ${passRate}%
- **Duration:** ${durationStr}

## Failures

${failuresInfo}

## Instructions

Provide a concise, actionable summary of this test run. Focus on:
1. Overall assessment of the test run
2. Key findings (patterns in failures, notable successes)
3. Actionable recommendations for the team
4. Any critical issues that need immediate attention

Keep the summary professional and focused on helping the team understand what happened and what to do next.

## Response Format

Respond with valid JSON matching this structure:
{
  "overview": "1-3 sentence summary of the test run",
  "keyFindings": [
    "Finding 1 (max 200 chars)",
    "Finding 2 (max 200 chars)"
  ],
  "recommendations": [
    "Recommendation 1 (max 200 chars)",
    "Recommendation 2 (max 200 chars)"
  ],
  "confidence": 0.0-1.0,
  "criticalIssues": [
    "Issue requiring immediate attention (max 200 chars)"
  ]
}

Guidelines:
- If pass rate is 100%, focus on what went well and any observations
- If there are failures, identify patterns (same error type, same area of app, etc.)
- Keep findings and recommendations actionable and specific
- Only include critical issues for genuine blockers
- Be conservative with confidence if the failure patterns are unclear`;
}

/**
 * Create prompt input from run results.
 */
export function createRunSummaryInput(options: {
  totalScenarios: number;
  passedScenarios: number;
  failedScenarios: number;
  skippedScenarios: number;
  duration_ms: number;
  failures?: Array<{
    scenarioId: string;
    scenarioName: string;
    errorCode: string;
    errorMessage: string;
    stepName: string;
  }>;
}): RunSummaryPromptInput {
  return {
    totalScenarios: options.totalScenarios,
    passedScenarios: options.passedScenarios,
    failedScenarios: options.failedScenarios,
    skippedScenarios: options.skippedScenarios,
    duration_ms: options.duration_ms,
    failures: options.failures ?? [],
  };
}
