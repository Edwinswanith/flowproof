# FlowProof

A production-grade, deterministic UI testing framework with strict DSL, Playwright-powered browser automation, and Google Gemini-powered intelligent error analysis.

## Project Overview

FlowProof provides a declarative YAML-based approach to UI testing with:
- Strict schema validation (unknown fields are errors)
- Anti-hallucination safeguards for LLM-powered analysis
- Comprehensive error classification and evidence collection
- Beautiful HTML reports with AI-powered insights

## Tech Stack

| Component | Technology |
|-----------|------------|
| Language | TypeScript (strict mode) |
| Runtime | Node.js 20+ |
| Browser | Playwright |
| Validation | Zod (strict schemas) |
| LLM | Google Gemini Pro |
| CLI | Commander |
| Logging | Pino |
| Testing | Vitest |

## Project Structure

```
flowproof/
├── src/
│   ├── index.ts              # Public API exports
│   ├── cli/
│   │   ├── index.ts          # CLI entry point
│   │   ├── output.ts         # Console formatting
│   │   └── commands/
│   │       ├── validate.ts   # flowproof validate
│   │       └── run.ts        # flowproof run
│   ├── config/
│   │   ├── loader.ts         # Config loading
│   │   ├── schema.ts         # Zod schemas (strict)
│   │   ├── validator.ts      # Cross-field validation
│   │   ├── env.ts            # Environment variables
│   │   └── index.ts
│   ├── scenario/
│   │   ├── loader.ts         # Scenario discovery
│   │   ├── parser.ts         # Markdown extraction
│   │   ├── schema.ts         # Scenario Zod schemas
│   │   ├── validator.ts      # Scenario validation
│   │   └── index.ts
│   ├── variables/
│   │   ├── builtins.ts       # Built-in variables
│   │   ├── store.ts          # Runtime variable store
│   │   ├── resolver.ts       # Variable interpolation
│   │   └── index.ts
│   ├── safety/
│   │   ├── url-guard.ts      # URL validation
│   │   ├── selector-guard.ts # Selector validation
│   │   ├── checker.ts        # Safety orchestration
│   │   └── index.ts
│   ├── runner/
│   │   ├── browser.ts        # Browser lifecycle
│   │   ├── context.ts        # Context management
│   │   ├── index.ts          # Test orchestration
│   │   └── actions/
│   │       ├── goto.ts
│   │       ├── click.ts
│   │       ├── fill.ts
│   │       ├── wait.ts
│   │       ├── assert.ts
│   │       ├── api-call.ts
│   │       └── index.ts
│   ├── auth/
│   │   ├── session-cookie.ts # Form/API login
│   │   ├── jwt.ts            # JWT token auth
│   │   ├── api-key.ts        # API key auth
│   │   └── index.ts
│   ├── reset/
│   │   ├── seed-script.ts    # Shell command reset
│   │   ├── api-reset.ts      # API endpoint reset
│   │   └── index.ts
│   ├── llm/
│   │   ├── client.ts         # Gemini API client
│   │   ├── error-analyzer.ts # Error analysis service
│   │   ├── selector-healer.ts# Selector suggestions
│   │   ├── summarizer.ts     # Run summary generation
│   │   ├── schemas/
│   │   │   ├── error-analysis.ts
│   │   │   ├── selector-hints.ts
│   │   │   ├── run-summary.ts
│   │   │   └── index.ts
│   │   ├── prompts/
│   │   │   ├── error-analysis.ts
│   │   │   ├── selector-hints.ts
│   │   │   ├── run-summary.ts
│   │   │   └── index.ts
│   │   ├── validators/
│   │   │   ├── reference-checker.ts
│   │   │   ├── confidence-filter.ts
│   │   │   └── index.ts
│   │   └── index.ts
│   ├── classification/
│   │   ├── codes.ts          # Error code utilities
│   │   ├── rules.ts          # Classification rules
│   │   ├── classifier.ts     # Error classifier
│   │   └── index.ts
│   ├── evidence/
│   │   ├── screenshot.ts     # Screenshot capture
│   │   ├── trace.ts          # Playwright traces
│   │   ├── video.ts          # Video recording
│   │   ├── collector.ts      # Evidence orchestration
│   │   └── index.ts
│   ├── report/
│   │   ├── redactor.ts       # Sensitive data redaction
│   │   ├── json.ts           # JSON report
│   │   ├── html.ts           # HTML report
│   │   ├── generator.ts      # Report orchestration
│   │   └── index.ts
│   ├── types/
│   │   ├── config.ts
│   │   ├── scenario.ts
│   │   ├── errors.ts
│   │   ├── result.ts
│   │   ├── llm.ts
│   │   └── index.ts
│   └── utils/
│       ├── result.ts         # Result<T, E> pattern
│       ├── invariant.ts      # Runtime assertions
│       ├── logger.ts         # Structured logging
│       └── index.ts
├── examples/
│   ├── flowproof.yml         # Example configuration
│   └── scenarios/
│       ├── login.flowproof.yml
│       ├── create-item.md
│       └── api-integration.flowproof.yml
├── tests/
├── package.json
├── tsconfig.json
├── eslint.config.js
└── vitest.config.ts
```

## Key Design Patterns

### Result Pattern (No Exceptions)
```typescript
import { Result, ok, err } from './utils/result.js';

function doSomething(): Result<Data, Error> {
  if (success) return ok(data);
  return err(error);
}
```

### Anti-Hallucination Architecture
1. **Structured Output**: JSON mode with Zod schema validation
2. **Reference Verification**: Validate all LLM-generated selectors/URLs exist
3. **Confidence Filtering**: Reject low-confidence suggestions
4. **Human Review Flags**: Clearly mark AI-generated content

### Confidence Thresholds
```typescript
const THRESHOLDS = {
  suggestionMinimum: 0.7,    // Show suggestions above this
  humanReviewThreshold: 0.5, // Flag for review below this
  rejectionThreshold: 0.3,   // Reject below this
};
```

## CLI Commands

```bash
# Validate configuration and scenarios
flowproof validate

# Run all scenarios
flowproof run

# Run with options
flowproof run --tags smoke --headless
flowproof run --scenario BK01
```

## Configuration (flowproof.yml)

```yaml
version: "1.0"
project:
  name: My App
  app_url: http://localhost:3000
  scenarios_dir: ./scenarios

runner:
  browser: chromium
  headless: true
  viewport: { width: 1280, height: 720 }

auth:
  strategy: session_cookie
  roles:
    admin: { email: admin@test.com, password: ${ADMIN_PASSWORD} }
  login:
    url: /login
    method: form_submit
    selectors:
      email: '[data-testid="email-input"]'
      password: '[data-testid="password-input"]'
      submit: '[data-testid="login-button"]'
      success: '[data-testid="dashboard"]'

safety:
  allowed_base_urls: [http://localhost:3000]
  require_data_testid: false
  warn_on_missing_testid: true

llm:
  provider: gemini
  api_key: ${GEMINI_API_KEY}
  model: gemini-1.5-pro
  features:
    error_analysis: true
    selector_hints: true
    run_summaries: true

report:
  format: both
  output_dir: ./flowproof-reports
```

## Scenario Format

```yaml
# scenarios/login.flowproof.yml
id: LGN01
name: User login flow
role: admin
tags: [auth, smoke]

steps:
  - name: Navigate to login
    action: goto
    url: /login
    wait_until: networkidle

  - name: Enter email
    action: fill
    selector: '[data-testid="email-input"]'
    value: ${CREDENTIALS.email}

  - name: Submit login
    action: click
    selector: '[data-testid="login-button"]'

  - name: Verify dashboard
    action: assert
    type: text
    selector: '[data-testid="welcome-message"]'
    expected: Welcome
    comparison: contains
```

## Built-in Variables

| Variable | Description | Example |
|----------|-------------|---------|
| `${DATE}` | Current date | 2025-01-08 |
| `${TIME}` | Current time | 14:30:45 |
| `${NOW}` | ISO timestamp | 2025-01-08T14:30:45.123Z |
| `${UUID}` | Random UUID | a1b2c3d4-... |
| `${RANDOM:n}` | Random n-digit number | ${RANDOM:6} -> 847293 |
| `${ENV:NAME}` | Environment variable | ${ENV:API_KEY} |
| `${var.name.path}` | Stored variable | ${var.response.body.id} |

## Error Categories (Priority Order)

1. **SAFETY** - Security violations (blocked URLs, selectors)
2. **RESET** - State reset failures
3. **AUTH** - Authentication failures
4. **NETWORK** - Network/API errors
5. **NAVIGATION** - Page navigation failures
6. **SELECTOR** - Element not found
7. **ACTIONABILITY** - Element not interactable
8. **ASSERTION** - Test assertions failed
9. **TIMEOUT** - Operation timed out
10. **UNKNOWN** - Uncategorized errors

## Development

```bash
# Install dependencies
npm install

# Build
npm run build

# Run tests
npm test

# Type check
npm run typecheck

# Lint
npm run lint
```

## Key Files for Common Tasks

| Task | Files |
|------|-------|
| Add new action | `src/runner/actions/`, `src/scenario/schema.ts` |
| Add error code | `src/types/errors.ts`, `src/classification/rules.ts` |
| Modify config schema | `src/config/schema.ts` |
| Modify scenario schema | `src/scenario/schema.ts` |
| Add LLM feature | `src/llm/schemas/`, `src/llm/prompts/` |
| Modify reports | `src/report/html.ts`, `src/report/json.ts` |
