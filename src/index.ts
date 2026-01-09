/**
 * FlowProof - Production-grade UI testing framework with Gemini-powered analysis.
 *
 * @packageDocumentation
 */

// Configuration
export {
  loadConfig,
  FlowProofConfigSchema,
  type FlowProofConfig,
  type RunnerConfig as FlowProofRunnerConfig,
  type SafetyConfig,
  type AuthConfig,
  type ResetConfig,
  type EvidenceConfig,
  type ReportConfig,
  type LLMConfig,
} from './config/index.js';

// Scenarios
export {
  loadScenariosSync,
  isMarkdownScenario,
  isYamlScenario,
  validateScenarios,
  filterByTags,
  filterById,
  ScenarioSchema,
  StepSchema,
  type Step,
} from './scenario/index.js';

// Variables
export {
  VariableStore,
  resolveVariables,
  getBuiltinVariableDocs,
  type ResolverContext,
} from './variables/index.js';

// Safety
export {
  SafetyChecker,
  UrlGuard,
  SelectorGuard,
} from './safety/index.js';

// LLM
export {
  GeminiClient,
  ErrorAnalyzer,
  SelectorHealer,
  Summarizer,
  createSummarizer,
  ConfidenceFilter,
  ReferenceChecker,
} from './llm/index.js';

// Runner
export {
  createTestRunner,
  executeAction,
  TestRunner,
  type RunnerConfig,
  type TestRunResult,
  type ScenarioRunResult,
} from './runner/index.js';

// Authentication
export {
  authenticate,
  authenticateWithSessionCookie,
  authenticateWithJWT,
  authenticateWithAPIKey,
  needsReauthentication,
  type AuthContext,
  type AuthenticateOptions,
} from './auth/index.js';

// Reset
export {
  executeReset,
  willReset,
  type ResetOptions,
  type ResetResult,
} from './reset/index.js';

// Classification
export * from './classification/index.js';

// Evidence
export {
  createEvidenceCollector,
  captureScreenshot,
  shouldRecordVideo,
  getVideoContextConfig,
  type EvidenceArtifacts,
} from './evidence/index.js';

// Reporting
export {
  generateReports,
  generateJSONReport,
  generateHTMLReport,
  type ScenarioResult,
  type StepResult,
  type RunMetadata,
} from './report/index.js';

// Types - Error types only to avoid conflicts
export {
  createError,
  ErrorCodes,
  CategoryPriority,
  type FlowProofError,
  type ErrorCode,
  type ErrorCategory,
  type ErrorSeverity,
} from './types/errors.js';

// Utilities
export {
  ok,
  err,
  Ok,
  Err,
  combineResults,
  tryCatch,
  tryCatchAsync,
  type Result,
} from './utils/result.js';

export { logger, createLogger } from './utils/logger.js';
export { invariant, InvariantError } from './utils/invariant.js';
