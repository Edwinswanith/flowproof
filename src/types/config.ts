/**
 * Configuration type definitions for FlowProof.
 * Mirrors the flowproof.yml schema exactly.
 */

// ============ BROWSER CONFIGURATION ============

export type BrowserType = 'chromium' | 'firefox' | 'webkit';

export interface Viewport {
  readonly width: number;
  readonly height: number;
}

export interface Timeouts {
  readonly default_ms: number;
  readonly navigation_ms: number;
  readonly action_ms: number;
}

export interface RunnerConfig {
  readonly browser: BrowserType;
  readonly headless: boolean;
  readonly viewport: Viewport;
  readonly timeouts: Timeouts;
}

// ============ AUTH CONFIGURATION ============

export type AuthStrategy = 'none' | 'session_cookie' | 'jwt' | 'api_key';
export type LoginMethod = 'form_submit' | 'api_post';

export interface RoleCredentials {
  readonly email: string;
  readonly password: string;
}

export interface LoginSelectors {
  readonly email: string;
  readonly password: string;
  readonly submit: string;
  readonly success: string;
}

export interface LoginConfig {
  readonly url: string;
  readonly method: LoginMethod;
  readonly selectors: LoginSelectors;
}

export interface AuthConfig {
  readonly strategy: AuthStrategy;
  readonly roles: Record<string, RoleCredentials>;
  readonly login?: LoginConfig;
}

// ============ RESET CONFIGURATION ============

export type ResetStrategy = 'none' | 'seed_script' | 'api_reset';

export interface SeedConfig {
  readonly commands: readonly string[];
  readonly timeout_ms: number;
}

export interface ApiResetConfig {
  readonly method: 'GET' | 'POST' | 'PUT' | 'DELETE';
  readonly url: string;
  readonly headers?: Record<string, string>;
  readonly timeout_ms: number;
}

export interface ResetConfig {
  readonly strategy: ResetStrategy;
  readonly before_each_scenario: boolean;
  readonly after_each_scenario: boolean;
  readonly seed?: SeedConfig;
  readonly api?: ApiResetConfig;
}

// ============ EVIDENCE CONFIGURATION ============

export type EvidenceLevel = 'ci_minimal' | 'balanced' | 'full';

export interface ScreenshotConfig {
  readonly on_failure: boolean;
  readonly on_each_step: boolean;
}

export interface TraceConfig {
  readonly enabled: boolean;
  readonly on_failure_only: boolean;
}

export interface VideoConfig {
  readonly enabled: boolean;
}

export interface EvidenceConfig {
  readonly level: EvidenceLevel;
  readonly screenshots: ScreenshotConfig;
  readonly trace: TraceConfig;
  readonly video: VideoConfig;
}

// ============ SAFETY CONFIGURATION ============

export interface SafetyConfig {
  readonly allowed_base_urls: readonly string[];
  readonly require_data_testid: boolean;
  readonly warn_on_missing_testid: boolean;
  readonly blocked_urls: readonly string[];
  readonly blocked_selectors: readonly string[];
  readonly forbid_force_actions: boolean;
  readonly max_scenario_ms: number;
  readonly max_step_ms: number;
}

// ============ REPORT CONFIGURATION ============

export type ReportFormat = 'json' | 'html' | 'both';

export interface RedactConfig {
  readonly enabled: boolean;
  readonly patterns: readonly string[];
}

export interface ReportConfig {
  readonly output_dir: string;
  readonly artifacts_dir: string;
  readonly format: ReportFormat;
  readonly redact: RedactConfig;
}

// ============ PROJECT CONFIGURATION ============

export interface ProjectConfig {
  readonly name: string;
  readonly app_url: string;
  readonly scenarios_dir: string;
}

// ============ LLM CONFIGURATION ============

export interface LLMFeatures {
  readonly error_analysis: boolean;
  readonly selector_hints: boolean;
  readonly run_summaries: boolean;
}

export interface LLMThresholds {
  readonly min_confidence: number;
  readonly human_review_below: number;
}

export interface LLMConfig {
  readonly provider: 'gemini';
  readonly api_key: string;
  readonly model: string;
  readonly features: LLMFeatures;
  readonly thresholds: LLMThresholds;
}

// ============ ROOT CONFIGURATION ============

export interface FlowProofConfig {
  readonly version: '1.0';
  readonly project: ProjectConfig;
  readonly runner: RunnerConfig;
  readonly auth: AuthConfig;
  readonly reset: ResetConfig;
  readonly evidence: EvidenceConfig;
  readonly safety: SafetyConfig;
  readonly report: ReportConfig;
  readonly llm: LLMConfig;
}

// ============ PARTIAL CONFIGURATIONS (for defaults) ============

export type PartialRunnerConfig = Partial<RunnerConfig>;
export type PartialEvidenceConfig = Partial<EvidenceConfig>;
export type PartialSafetyConfig = Partial<SafetyConfig>;
export type PartialReportConfig = Partial<ReportConfig>;
export type PartialLLMConfig = Partial<LLMConfig>;

/**
 * Raw config from YAML before validation and env var resolution.
 */
export interface RawFlowProofConfig {
  readonly version?: string;
  readonly project?: Partial<ProjectConfig>;
  readonly runner?: PartialRunnerConfig;
  readonly auth?: Partial<AuthConfig>;
  readonly reset?: Partial<ResetConfig>;
  readonly evidence?: PartialEvidenceConfig;
  readonly safety?: PartialSafetyConfig;
  readonly report?: PartialReportConfig;
  readonly llm?: PartialLLMConfig;
  readonly [key: string]: unknown;
}
