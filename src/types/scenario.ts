/**
 * Scenario type definitions for FlowProof.
 * Defines the structure of test scenarios and their steps.
 */

// ============ COMMON TYPES ============

export type WaitUntil = 'load' | 'domcontentloaded' | 'networkidle';
export type WaitFor = 'selector' | 'url' | 'duration';
export type ElementState = 'visible' | 'hidden' | 'attached' | 'detached';
export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export type AssertionType =
  | 'url'
  | 'text'
  | 'visible'
  | 'not_visible'
  | 'exists'
  | 'not_exists'
  | 'count'
  | 'status_code';

export type ComparisonOperator =
  | 'equals'
  | 'contains'
  | 'starts_with'
  | 'ends_with'
  | 'matches';

// ============ STEP ACTIONS ============

export type StepAction =
  | 'goto'
  | 'click'
  | 'fill'
  | 'wait'
  | 'assert'
  | 'api_call';

/**
 * Common fields for all step types.
 */
export interface BaseStep {
  readonly name: string;
  readonly action: StepAction;
  readonly timeout_ms?: number;
  readonly critical?: boolean;
  readonly wait_after_ms?: number;
}

/**
 * Navigate to a URL.
 */
export interface GotoStep extends BaseStep {
  readonly action: 'goto';
  readonly url: string;
  readonly wait_until?: WaitUntil;
}

/**
 * Click an element.
 */
export interface ClickStep extends BaseStep {
  readonly action: 'click';
  readonly selector: string;
  readonly force?: boolean;
}

/**
 * Fill a form field.
 */
export interface FillStep extends BaseStep {
  readonly action: 'fill';
  readonly selector: string;
  readonly value: string;
  readonly clear_first?: boolean;
}

/**
 * Wait for a condition.
 */
export interface WaitStep extends BaseStep {
  readonly action: 'wait';
  readonly for: WaitFor;
  readonly selector?: string;
  readonly state?: ElementState;
  readonly url?: string;
  readonly duration_ms?: number;
}

/**
 * Inline assertion.
 */
export interface AssertStep extends BaseStep {
  readonly action: 'assert';
  readonly type: AssertionType;
  readonly selector?: string;
  readonly expected?: string | number;
  readonly comparison?: ComparisonOperator;
}

/**
 * HTTP API call.
 */
export interface ApiCallStep extends BaseStep {
  readonly action: 'api_call';
  readonly method: HttpMethod;
  readonly url: string;
  readonly headers?: Record<string, string>;
  readonly body?: unknown;
  readonly expect_status?: number;
  readonly store_response?: string;
}

export type Step =
  | GotoStep
  | ClickStep
  | FillStep
  | WaitStep
  | AssertStep
  | ApiCallStep;

// ============ ASSERTIONS ============

export interface Assertion {
  readonly type: AssertionType;
  readonly selector?: string;
  readonly expected?: string | number;
  readonly comparison?: ComparisonOperator;
}

// ============ SCENARIO ============

export interface Scenario {
  readonly id: string;
  readonly name: string;
  readonly steps: readonly Step[];
  readonly role?: string;
  readonly tags?: readonly string[];
  readonly timeout_ms?: number;
  readonly variables?: Record<string, string>;
  readonly assertions?: readonly Assertion[];
}

// ============ PARSED SCENARIO (with source info) ============

export type ScenarioSource = 'markdown' | 'yaml';

export interface ParsedScenario extends Scenario {
  readonly sourceFile: string;
  readonly sourceType: ScenarioSource;
}

// ============ RAW TYPES (before validation) ============

export interface RawStep {
  readonly name?: string;
  readonly action?: string;
  readonly timeout_ms?: number;
  readonly critical?: boolean;
  readonly wait_after_ms?: number;
  readonly [key: string]: unknown;
}

export interface RawScenario {
  readonly id?: string;
  readonly name?: string;
  readonly steps?: readonly RawStep[];
  readonly role?: string;
  readonly tags?: readonly string[];
  readonly timeout_ms?: number;
  readonly variables?: Record<string, string>;
  readonly assertions?: readonly Assertion[];
  readonly [key: string]: unknown;
}

// ============ STEP TYPE GUARDS ============

export function isGotoStep(step: Step): step is GotoStep {
  return step.action === 'goto';
}

export function isClickStep(step: Step): step is ClickStep {
  return step.action === 'click';
}

export function isFillStep(step: Step): step is FillStep {
  return step.action === 'fill';
}

export function isWaitStep(step: Step): step is WaitStep {
  return step.action === 'wait';
}

export function isAssertStep(step: Step): step is AssertStep {
  return step.action === 'assert';
}

export function isApiCallStep(step: Step): step is ApiCallStep {
  return step.action === 'api_call';
}

/**
 * Get the selector from a step if it has one.
 */
export function getStepSelector(step: Step): string | undefined {
  if (isClickStep(step) || isFillStep(step)) {
    return step.selector;
  }
  if (isWaitStep(step) && step.for === 'selector') {
    return step.selector;
  }
  if (isAssertStep(step)) {
    return step.selector;
  }
  return undefined;
}

/**
 * Get the URL from a step if it has one.
 */
export function getStepUrl(step: Step): string | undefined {
  if (isGotoStep(step) || isApiCallStep(step)) {
    return step.url;
  }
  if (isWaitStep(step) && step.for === 'url') {
    return step.url;
  }
  return undefined;
}
