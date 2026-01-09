/**
 * Zod schemas for FlowProof scenario validation.
 * All schemas use strict mode - unknown fields are errors.
 */

import { z } from 'zod';

// ============ ID PATTERN ============

/**
 * Scenario ID pattern: 2-4 uppercase letters followed by 2-4 digits
 * Examples: BK01, AUTH123, TST1234
 */
const SCENARIO_ID_PATTERN = /^[A-Z]{2,4}[0-9]{2,4}$/;

// ============ COMMON SCHEMAS ============

export const WaitUntilSchema = z.enum(['load', 'domcontentloaded', 'networkidle']);
export const WaitForSchema = z.enum(['selector', 'url', 'duration']);
export const ElementStateSchema = z.enum(['visible', 'hidden', 'attached', 'detached']);
export const HttpMethodSchema = z.enum(['GET', 'POST', 'PUT', 'PATCH', 'DELETE']);

export const AssertionTypeSchema = z.enum([
  'url',
  'text',
  'visible',
  'not_visible',
  'exists',
  'not_exists',
  'count',
  'status_code',
]);

export const ComparisonOperatorSchema = z.enum([
  'equals',
  'contains',
  'starts_with',
  'ends_with',
  'matches',
]);

// ============ BASE STEP SCHEMA ============

const BaseStepFields = {
  name: z.string().min(1).max(200),
  timeout_ms: z.number().int().positive().optional(),
  critical: z.boolean().optional().default(true),
  wait_after_ms: z.number().int().nonnegative().optional().default(0),
};

// ============ ACTION SCHEMAS ============

export const GotoStepSchema = z
  .object({
    ...BaseStepFields,
    action: z.literal('goto'),
    url: z.string().min(1),
    wait_until: WaitUntilSchema.optional().default('load'),
  })
  .strict();

export const ClickStepSchema = z
  .object({
    ...BaseStepFields,
    action: z.literal('click'),
    selector: z.string().min(1),
    force: z.boolean().optional().default(false),
  })
  .strict();

export const FillStepSchema = z
  .object({
    ...BaseStepFields,
    action: z.literal('fill'),
    selector: z.string().min(1),
    value: z.string(),
    clear_first: z.boolean().optional().default(true),
  })
  .strict();

export const WaitSelectorStepSchema = z
  .object({
    ...BaseStepFields,
    action: z.literal('wait'),
    for: z.literal('selector'),
    selector: z.string().min(1),
    state: ElementStateSchema.optional().default('visible'),
  })
  .strict();

export const WaitUrlStepSchema = z
  .object({
    ...BaseStepFields,
    action: z.literal('wait'),
    for: z.literal('url'),
    url: z.string().min(1),
  })
  .strict();

export const WaitDurationStepSchema = z
  .object({
    ...BaseStepFields,
    action: z.literal('wait'),
    for: z.literal('duration'),
    duration_ms: z.number().int().positive(),
  })
  .strict();

export const WaitStepSchema = z.discriminatedUnion('for', [
  WaitSelectorStepSchema,
  WaitUrlStepSchema,
  WaitDurationStepSchema,
]);

export const AssertStepSchema = z
  .object({
    ...BaseStepFields,
    action: z.literal('assert'),
    type: AssertionTypeSchema,
    selector: z.string().min(1).optional(),
    expected: z.union([z.string(), z.number()]).optional(),
    comparison: ComparisonOperatorSchema.optional().default('equals'),
  })
  .strict()
  .refine(
    (data) => {
      // selector is required for element-based assertions
      const needsSelector = ['text', 'visible', 'not_visible', 'exists', 'not_exists', 'count'];
      if (needsSelector.includes(data.type)) {
        return data.selector !== undefined;
      }
      return true;
    },
    {
      message: 'selector is required for this assertion type',
      path: ['selector'],
    }
  )
  .refine(
    (data) => {
      // expected is required for comparison assertions
      const needsExpected = ['url', 'text', 'count', 'status_code'];
      if (needsExpected.includes(data.type)) {
        return data.expected !== undefined;
      }
      return true;
    },
    {
      message: 'expected value is required for this assertion type',
      path: ['expected'],
    }
  );

export const ApiCallStepSchema = z
  .object({
    ...BaseStepFields,
    action: z.literal('api_call'),
    method: HttpMethodSchema.default('GET'),
    url: z.string().min(1),
    headers: z.record(z.string(), z.string()).optional(),
    body: z.unknown().optional(),
    expect_status: z.number().int().min(100).max(599).optional(),
    store_response: z.string().min(1).optional(),
  })
  .strict();

// ============ COMBINED STEP SCHEMA ============

// Base wait step schema for discriminated union (without refinement)
const WaitStepBaseSchema = z
  .object({
    ...BaseStepFields,
    action: z.literal('wait'),
    for: WaitForSchema,
    selector: z.string().min(1).optional(),
    state: ElementStateSchema.optional(),
    url: z.string().min(1).optional(),
    duration_ms: z.number().int().positive().optional(),
  })
  .strict();

// Base assert step schema for discriminated union (without refinement)
const AssertStepBaseSchema = z
  .object({
    ...BaseStepFields,
    action: z.literal('assert'),
    type: AssertionTypeSchema,
    selector: z.string().min(1).optional(),
    expected: z.union([z.string(), z.number()]).optional(),
    comparison: ComparisonOperatorSchema.optional().default('equals'),
  })
  .strict();

export const StepSchema = z.discriminatedUnion('action', [
  GotoStepSchema,
  ClickStepSchema,
  FillStepSchema,
  WaitStepBaseSchema,
  AssertStepBaseSchema,
  ApiCallStepSchema,
]);

// ============ ASSERTION SCHEMA (end of scenario) ============

export const AssertionSchema = z
  .object({
    type: AssertionTypeSchema,
    selector: z.string().min(1).optional(),
    expected: z.union([z.string(), z.number()]).optional(),
    comparison: ComparisonOperatorSchema.optional().default('equals'),
  })
  .strict();

// ============ SCENARIO SCHEMA ============

export const ScenarioSchema = z
  .object({
    id: z
      .string()
      .regex(SCENARIO_ID_PATTERN, 'ID must be 2-4 uppercase letters followed by 2-4 digits'),
    name: z.string().min(3).max(120),
    steps: z.array(StepSchema).min(1),
    role: z.string().min(1).optional(),
    tags: z.array(z.string().min(1)).optional().default([]),
    timeout_ms: z.number().int().positive().optional(),
    variables: z.record(z.string(), z.string()).optional().default({}),
    assertions: z.array(AssertionSchema).optional().default([]),
  })
  .strict();

// ============ TYPE EXPORTS ============

export type WaitUntil = z.infer<typeof WaitUntilSchema>;
export type WaitFor = z.infer<typeof WaitForSchema>;
export type ElementState = z.infer<typeof ElementStateSchema>;
export type HttpMethod = z.infer<typeof HttpMethodSchema>;
export type AssertionType = z.infer<typeof AssertionTypeSchema>;
export type ComparisonOperator = z.infer<typeof ComparisonOperatorSchema>;
export type GotoStep = z.infer<typeof GotoStepSchema>;
export type ClickStep = z.infer<typeof ClickStepSchema>;
export type FillStep = z.infer<typeof FillStepSchema>;
export type WaitStep = z.infer<typeof WaitStepSchema>;
export type WaitSelectorStep = z.infer<typeof WaitSelectorStepSchema>;
export type WaitUrlStep = z.infer<typeof WaitUrlStepSchema>;
export type WaitDurationStep = z.infer<typeof WaitDurationStepSchema>;
export type AssertStep = z.infer<typeof AssertStepSchema>;
export type ApiCallStep = z.infer<typeof ApiCallStepSchema>;
export type Step = z.infer<typeof StepSchema>;
export type Assertion = z.infer<typeof AssertionSchema>;
export type Scenario = z.infer<typeof ScenarioSchema>;

/**
 * Alias for Scenario - parsed and validated scenario.
 */
export type ParsedScenario = Scenario;
