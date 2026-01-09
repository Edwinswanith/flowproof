/**
 * Result and execution types for FlowProof.
 * Defines the structure of test execution results and reports.
 */

import type { ErrorCode, ErrorCategory, FlowProofError } from './errors.js';
import type { Assertion, Step } from './scenario.js';

// ============ STATUS TYPES ============

export type StepStatus = 'PASSED' | 'FAILED' | 'SKIPPED';
export type ScenarioStatus = 'PASSED' | 'FAILED' | 'SKIPPED';
export type RunStatus = 'PASSED' | 'FAILED';

// ============ EVIDENCE ============

export interface Evidence {
  readonly screenshot?: string;
  readonly trace?: string;
  readonly video?: string;
  readonly dom_snapshot?: string;
}

// ============ STEP RESULT ============

export interface StepResult {
  readonly index: number;
  readonly name: string;
  readonly action: string;
  readonly status: StepStatus;
  readonly duration_ms: number;
  readonly error?: StepError;
  readonly evidence?: Evidence;
}

export interface StepError {
  readonly code: ErrorCode;
  readonly category: ErrorCategory;
  readonly message: string;
  readonly suggestion: string;
  readonly details?: Record<string, unknown>;
}

// ============ ASSERTION RESULT ============

export interface AssertionResult {
  readonly assertion: Assertion;
  readonly status: 'PASSED' | 'FAILED' | 'SKIPPED';
  readonly actual?: string | number;
  readonly message?: string;
}

// ============ LLM ANALYSIS ============

export interface LLMSuggestion {
  readonly action: string;
  readonly description: string;
  readonly suggestedSelector?: string;
  readonly confidence: number;
}

export interface LLMErrorAnalysis {
  readonly confidence: number;
  readonly rootCause: {
    readonly category: string;
    readonly explanation: string;
    readonly relatedSelector?: string;
    readonly relatedStatusCode?: number;
  };
  readonly suggestions: readonly LLMSuggestion[];
  readonly requiresHumanReview: boolean;
  readonly verificationIssues?: readonly string[];
}

export interface LLMSelectorHint {
  readonly selector: string;
  readonly confidence: number;
  readonly explanation: string;
}

export interface LLMSelectorHints {
  readonly originalSelector: string;
  readonly hints: readonly LLMSelectorHint[];
  readonly requiresHumanReview: boolean;
}

// ============ FAILURE CLASSIFICATION ============

export interface FailureClassification {
  readonly code: ErrorCode;
  readonly category: ErrorCategory;
  readonly message: string;
  readonly suggestion: string;
  readonly details: {
    readonly action: string;
    readonly selector?: string;
    readonly url?: string;
    readonly timeout_ms?: number;
    readonly [key: string]: unknown;
  };
  readonly originalError?: string;
  readonly stackTrace?: string;
  readonly timestamp: string;
  readonly llmAnalysis?: LLMErrorAnalysis;
  readonly selectorHints?: LLMSelectorHints;
}

// ============ SCENARIO RESULT ============

export interface ScenarioFailure {
  readonly classification: FailureClassification;
  readonly evidence: Evidence;
}

export interface ScenarioResult {
  readonly id: string;
  readonly name: string;
  readonly status: ScenarioStatus;
  readonly duration_ms: number;
  readonly steps: readonly StepResult[];
  readonly assertions: readonly AssertionResult[];
  readonly failure?: ScenarioFailure;
  readonly tags?: readonly string[];
  readonly role?: string;
}

// ============ RUN RESULT ============

export interface RunSummary {
  readonly total: number;
  readonly passed: number;
  readonly failed: number;
  readonly skipped: number;
  readonly duration_ms: number;
}

export interface LLMRunSummary {
  readonly overview: string;
  readonly keyFindings: readonly string[];
  readonly recommendations: readonly string[];
  readonly confidence: number;
}

export interface RunResult {
  readonly run_id: string;
  readonly app_url: string;
  readonly started_at: string;
  readonly completed_at: string;
  readonly status: RunStatus;
  readonly summary: RunSummary;
  readonly scenarios: readonly ScenarioResult[];
  readonly llmSummary?: LLMRunSummary;
}

// ============ REPORT ============

export interface ReportMetadata {
  readonly flowproof_version: string;
  readonly config_path: string;
  readonly scenarios_dir: string;
  readonly browser: string;
  readonly headless: boolean;
}

export interface Report {
  readonly metadata: ReportMetadata;
  readonly result: RunResult;
}

// ============ EXECUTION CONTEXT ============

/**
 * Context passed to step executors.
 */
export interface ExecutionContext {
  readonly scenarioId: string;
  readonly stepIndex: number;
  readonly step: Step;
  readonly appUrl: string;
  readonly variables: Map<string, unknown>;
  readonly pageUrl: string;
  readonly selectors: readonly string[];
  readonly navigationHistory: readonly string[];
  readonly apiResponses: ReadonlyMap<string, unknown>;
}

/**
 * Context for LLM error analysis.
 */
export interface ErrorAnalysisContext {
  readonly error: FlowProofError;
  readonly executionContext: ExecutionContext;
  readonly domSnapshot?: string;
  readonly consoleErrors?: readonly string[];
  readonly networkErrors?: readonly string[];
}
