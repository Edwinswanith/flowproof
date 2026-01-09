/**
 * LLM-related type definitions for FlowProof.
 * Defines input/output structures for Gemini integration.
 */

// ============ ERROR ANALYSIS ============

export type LLMRootCauseCategory =
  | 'SELECTOR'
  | 'NETWORK'
  | 'TIMING'
  | 'APP_BUG'
  | 'TEST_BUG';

export type LLMSuggestionAction =
  | 'CHECK_SELECTOR'
  | 'ADD_WAIT'
  | 'CHECK_NETWORK'
  | 'FIX_APP'
  | 'UPDATE_TEST';

export interface LLMRootCause {
  readonly category: LLMRootCauseCategory;
  readonly explanation: string;
  readonly relatedSelector?: string;
  readonly relatedStatusCode?: number;
}

export interface LLMSuggestionItem {
  readonly action: LLMSuggestionAction;
  readonly description: string;
  readonly suggestedSelector?: string;
  readonly confidence: number;
}

export interface LLMErrorAnalysisOutput {
  readonly confidence: number;
  readonly rootCause: LLMRootCause;
  readonly suggestions: readonly LLMSuggestionItem[];
  readonly requiresHumanReview: boolean;
}

// ============ SELECTOR HINTS ============

export interface LLMSelectorHintItem {
  readonly selector: string;
  readonly confidence: number;
  readonly explanation: string;
  readonly selectorType: 'css' | 'xpath' | 'data-testid';
}

export interface LLMSelectorHintsOutput {
  readonly originalSelector: string;
  readonly hints: readonly LLMSelectorHintItem[];
  readonly pageContext: string;
}

// ============ RUN SUMMARY ============

export interface LLMRunSummaryOutput {
  readonly overview: string;
  readonly keyFindings: readonly string[];
  readonly recommendations: readonly string[];
  readonly confidence: number;
  readonly criticalIssues: readonly string[];
}

// ============ PROMPT INPUTS ============

export interface ErrorAnalysisPromptInput {
  readonly errorCode: string;
  readonly errorMessage: string;
  readonly errorCategory: string;
  readonly action: string;
  readonly stepName: string;
  readonly selector?: string;
  readonly url?: string;
  readonly timeout_ms?: number;
  readonly pageUrl: string;
  readonly domSnapshot?: string;
  readonly consoleErrors?: readonly string[];
  readonly networkErrors?: readonly string[];
  readonly previousSteps: readonly {
    readonly name: string;
    readonly action: string;
    readonly status: string;
  }[];
}

export interface SelectorHintPromptInput {
  readonly failedSelector: string;
  readonly stepName: string;
  readonly stepAction: string;
  readonly intent: string;
  readonly domSnapshot: string;
  readonly pageUrl: string;
  readonly visibleText: readonly string[];
}

export interface RunSummaryPromptInput {
  readonly totalScenarios: number;
  readonly passedScenarios: number;
  readonly failedScenarios: number;
  readonly skippedScenarios: number;
  readonly duration_ms: number;
  readonly failures: readonly {
    readonly scenarioId: string;
    readonly scenarioName: string;
    readonly errorCode: string;
    readonly errorMessage: string;
    readonly stepName: string;
  }[];
}

// ============ VALIDATION TYPES ============

export interface ValidationIssue {
  readonly field: string;
  readonly issue: string;
  readonly value?: unknown;
}

export interface ValidatedAnalysis<T> {
  readonly data: T;
  readonly validationIssues: readonly ValidationIssue[];
  readonly wasModified: boolean;
}

export interface FilteredAnalysis<T> {
  readonly rejected: boolean;
  readonly reason?: string;
  readonly data?: T;
  readonly requiresHumanReview: boolean;
}

// ============ CLIENT TYPES ============

export interface LLMClientConfig {
  readonly apiKey: string;
  readonly model: string;
  readonly maxRetries: number;
  readonly retryDelay_ms: number;
  readonly timeout_ms: number;
}

export interface LLMRequestOptions {
  readonly temperature?: number;
  readonly maxTokens?: number;
  readonly timeout_ms?: number;
}

export type LLMErrorCode =
  | 'API_ERROR'
  | 'RATE_LIMIT'
  | 'TIMEOUT'
  | 'INVALID_RESPONSE'
  | 'SCHEMA_VALIDATION_FAILED'
  | 'NETWORK_ERROR'
  | 'LOW_CONFIDENCE';

export interface LLMError {
  readonly code: LLMErrorCode;
  readonly message: string;
  readonly raw?: string;
  readonly retryable: boolean;
}

// ============ CONFIDENCE THRESHOLDS ============

export interface ConfidenceThresholds {
  readonly suggestionMinimum: number;
  readonly humanReviewThreshold: number;
  readonly rejectionThreshold: number;
}

export const DEFAULT_CONFIDENCE_THRESHOLDS: ConfidenceThresholds = {
  suggestionMinimum: 0.7,
  humanReviewThreshold: 0.5,
  rejectionThreshold: 0.3,
} as const;

// ============ REFERENCE VERIFICATION ============

export interface ReferenceVerificationResult {
  readonly valid: boolean;
  readonly issues: readonly string[];
}

export interface SelectorVerificationResult {
  readonly valid: boolean;
  readonly syntaxError?: string;
  readonly existsInDom: boolean;
}

// ============ SERVICE INTERFACES ============

export interface IErrorAnalyzer {
  analyze(
    error: ErrorAnalysisPromptInput
  ): Promise<ValidatedAnalysis<LLMErrorAnalysisOutput> | null>;
}

export interface ISelectorHealer {
  suggestAlternatives(
    input: SelectorHintPromptInput
  ): Promise<ValidatedAnalysis<LLMSelectorHintsOutput> | null>;
}

export interface IRunSummarizer {
  summarize(
    input: RunSummaryPromptInput
  ): Promise<ValidatedAnalysis<LLMRunSummaryOutput> | null>;
}
