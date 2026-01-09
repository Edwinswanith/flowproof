/**
 * Zod schemas for FlowProof configuration validation.
 * All schemas use strict mode - unknown fields are errors.
 */

import { z } from 'zod';

// ============ PRIMITIVE SCHEMAS ============

const PositiveInt = z.number().int().positive();
const NonNegativeInt = z.number().int().nonnegative();
const UrlString = z.string().url();
const PathString = z.string().min(1);

// ============ VIEWPORT SCHEMA ============

export const ViewportSchema = z
  .object({
    width: PositiveInt.describe('Viewport width in pixels'),
    height: PositiveInt.describe('Viewport height in pixels'),
  })
  .strict();

// ============ TIMEOUTS SCHEMA ============

export const TimeoutsSchema = z
  .object({
    default_ms: PositiveInt.default(30000).describe('Default timeout in milliseconds'),
    navigation_ms: PositiveInt.default(60000).describe('Navigation timeout in milliseconds'),
    action_ms: PositiveInt.default(10000).describe('Action timeout in milliseconds'),
  })
  .strict();

// ============ RUNNER SCHEMA ============

export const BrowserTypeSchema = z.enum(['chromium', 'firefox', 'webkit']);

export const RunnerSchema = z
  .object({
    browser: BrowserTypeSchema.default('chromium'),
    headless: z.boolean().default(true),
    viewport: ViewportSchema.default({ width: 1280, height: 720 }),
    timeouts: TimeoutsSchema.default({}),
  })
  .strict();

// ============ AUTH SCHEMA ============

export const AuthStrategySchema = z.enum(['none', 'session_cookie', 'jwt', 'api_key']);
export const LoginMethodSchema = z.enum(['form_submit', 'api_post']);

export const RoleCredentialsSchema = z
  .object({
    email: z.string().min(1),
    password: z.string().min(1),
  })
  .strict();

export const LoginSelectorsSchema = z
  .object({
    email: z.string().min(1),
    password: z.string().min(1),
    submit: z.string().min(1),
    success: z.string().min(1),
  })
  .strict();

export const LoginConfigSchema = z
  .object({
    url: z.string().min(1),
    method: LoginMethodSchema.default('form_submit'),
    selectors: LoginSelectorsSchema,
  })
  .strict();

export const AuthSchema = z
  .object({
    strategy: AuthStrategySchema.default('none'),
    roles: z.record(z.string(), RoleCredentialsSchema).default({}),
    login: LoginConfigSchema.optional(),
  })
  .strict()
  .refine(
    (data) => {
      if (data.strategy !== 'none' && data.strategy !== 'api_key') {
        return data.login !== undefined;
      }
      return true;
    },
    {
      message: 'login configuration is required when auth.strategy is session_cookie or jwt',
      path: ['login'],
    }
  );

// ============ RESET SCHEMA ============

export const ResetStrategySchema = z.enum(['none', 'seed_script', 'api_reset']);

export const SeedConfigSchema = z
  .object({
    commands: z.array(z.string().min(1)).min(1),
    timeout_ms: PositiveInt.default(120000),
  })
  .strict();

export const ApiResetConfigSchema = z
  .object({
    method: z.enum(['GET', 'POST', 'PUT', 'DELETE']).default('POST'),
    url: z.string().min(1),
    headers: z.record(z.string(), z.string()).optional(),
    timeout_ms: PositiveInt.default(60000),
  })
  .strict();

export const ResetSchema = z
  .object({
    strategy: ResetStrategySchema.default('none'),
    before_each_scenario: z.boolean().default(true),
    after_each_scenario: z.boolean().default(false),
    seed: SeedConfigSchema.optional(),
    api: ApiResetConfigSchema.optional(),
  })
  .strict()
  .refine(
    (data) => {
      if (data.strategy === 'seed_script') {
        return data.seed !== undefined;
      }
      return true;
    },
    {
      message: 'seed configuration is required when reset.strategy is seed_script',
      path: ['seed'],
    }
  )
  .refine(
    (data) => {
      if (data.strategy === 'api_reset') {
        return data.api !== undefined;
      }
      return true;
    },
    {
      message: 'api configuration is required when reset.strategy is api_reset',
      path: ['api'],
    }
  );

// ============ EVIDENCE SCHEMA ============

export const EvidenceLevelSchema = z.enum(['ci_minimal', 'balanced', 'full']);

export const ScreenshotConfigSchema = z
  .object({
    on_failure: z.boolean().default(true),
    on_each_step: z.boolean().default(false),
  })
  .strict();

export const TraceConfigSchema = z
  .object({
    enabled: z.boolean().default(true),
    on_failure_only: z.boolean().default(true),
  })
  .strict();

export const VideoConfigSchema = z
  .object({
    enabled: z.boolean().default(false),
  })
  .strict();

export const EvidenceSchema = z
  .object({
    level: EvidenceLevelSchema.default('ci_minimal'),
    screenshots: ScreenshotConfigSchema.default({}),
    trace: TraceConfigSchema.default({}),
    video: VideoConfigSchema.default({}),
  })
  .strict();

// ============ SAFETY SCHEMA ============

export const SafetySchema = z
  .object({
    allowed_base_urls: z.array(z.string().min(1)).min(1),
    require_data_testid: z.boolean().default(false),
    warn_on_missing_testid: z.boolean().default(true),
    blocked_urls: z.array(z.string().min(1)).default([]),
    blocked_selectors: z.array(z.string().min(1)).default([]),
    forbid_force_actions: z.boolean().default(true),
    max_scenario_ms: PositiveInt.default(300000),
    max_step_ms: PositiveInt.default(30000),
  })
  .strict();

// ============ REPORT SCHEMA ============

export const ReportFormatSchema = z.enum(['json', 'html', 'both']);

export const RedactConfigSchema = z
  .object({
    enabled: z.boolean().default(true),
    patterns: z
      .array(z.string().min(1))
      .default(['password', 'token', 'secret', 'api_key', 'authorization', 'cookie', 'set-cookie']),
  })
  .strict();

export const ReportSchema = z
  .object({
    output_dir: PathString.default('./flowproof-reports'),
    artifacts_dir: PathString.default('./flowproof-artifacts'),
    format: ReportFormatSchema.default('both'),
    redact: RedactConfigSchema.default({}),
  })
  .strict();

// ============ PROJECT SCHEMA ============

export const ProjectSchema = z
  .object({
    name: z.string().min(1).max(100),
    app_url: z.string().min(1),
    scenarios_dir: PathString.default('./scenarios'),
  })
  .strict();

// ============ LLM SCHEMA ============

export const LLMFeaturesSchema = z
  .object({
    error_analysis: z.boolean().default(true),
    selector_hints: z.boolean().default(true),
    run_summaries: z.boolean().default(true),
  })
  .strict();

export const LLMThresholdsSchema = z
  .object({
    min_confidence: z.number().min(0).max(1).default(0.7),
    human_review_below: z.number().min(0).max(1).default(0.5),
  })
  .strict();

export const LLMSchema = z
  .object({
    provider: z.literal('gemini'),
    api_key: z.string().min(1),
    model: z.string().min(1).default('gemini-1.5-pro'),
    features: LLMFeaturesSchema.default({}),
    thresholds: LLMThresholdsSchema.default({}),
  })
  .strict();

// ============ ROOT CONFIG SCHEMA ============

export const FlowProofConfigSchema = z
  .object({
    version: z.literal('1.0'),
    project: ProjectSchema,
    runner: RunnerSchema.default({}),
    auth: AuthSchema.default({ strategy: 'none', roles: {} }),
    reset: ResetSchema.default({ strategy: 'none' }),
    evidence: EvidenceSchema.default({}),
    safety: SafetySchema,
    report: ReportSchema.default({}),
    llm: LLMSchema,
  })
  .strict();

// ============ TYPE EXPORTS ============

export type BrowserType = z.infer<typeof BrowserTypeSchema>;
export type Viewport = z.infer<typeof ViewportSchema>;
export type ViewportConfig = z.infer<typeof ViewportSchema>;
export type TimeoutsConfig = z.infer<typeof TimeoutsSchema>;
export type RunnerConfig = z.infer<typeof RunnerSchema>;
export type AuthStrategy = z.infer<typeof AuthStrategySchema>;
export type LoginMethod = z.infer<typeof LoginMethodSchema>;
export type AuthConfig = z.infer<typeof AuthSchema>;
export type ResetStrategy = z.infer<typeof ResetStrategySchema>;
export type ResetConfig = z.infer<typeof ResetSchema>;
export type EvidenceLevel = z.infer<typeof EvidenceLevelSchema>;
export type EvidenceConfig = z.infer<typeof EvidenceSchema>;
export type SafetyConfig = z.infer<typeof SafetySchema>;
export type ReportFormat = z.infer<typeof ReportFormatSchema>;
export type ReportConfig = z.infer<typeof ReportSchema>;
export type ProjectConfig = z.infer<typeof ProjectSchema>;
export type LLMConfig = z.infer<typeof LLMSchema>;
export type FlowProofConfig = z.infer<typeof FlowProofConfigSchema>;
