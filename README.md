# FlowProof

**Production-grade deterministic UI testing framework with Playwright and Gemini-powered intelligent analysis.**

FlowProof runs test scenarios written in a strict DSL, using Playwright as the browser automation engine. It features structured error classification, evidence collection, and AI-powered insights via Google Gemini.

## Key Principles

- **Deterministic Parsing**: Same files always produce the same AST
- **Deterministic Classification**: Same errors always produce the same output
- **Runtime Awareness**: Execution is acknowledged as potentially flaky - managed, not denied
- **Strict Validation**: Fail fast on schema mistakes; unknown fields are errors
- **Safety Gates**: Prevent destructive execution through URL/selector whitelisting

## Table of Contents

- [Installation](#installation)
- [Quick Start](#quick-start)
- [Configuration](#configuration)
- [Writing Scenarios](#writing-scenarios)
- [Step Actions](#step-actions)
- [Variables](#variables)
- [Safety System](#safety-system)
- [Error Classification](#error-classification)
- [Reports & Evidence](#reports--evidence)
- [CLI Reference](#cli-reference)
- [Examples](#examples)

---

## Installation

### Prerequisites

- **Node.js**: 20.0.0 or higher
- **npm** or compatible package manager

### Install

```bash
npm install flowproof
```

For global CLI access:

```bash
npm install -g flowproof
```

---

## Quick Start

### 1. Create Configuration File

Create `flowproof.yml` in your project root:

```yaml
version: "1.0"

project:
  name: my-app
  app_url: http://localhost:3000
  scenarios_dir: ./scenarios

safety:
  allowed_base_urls:
    - http://localhost:3000

llm:
  provider: gemini
  api_key: ${GEMINI_API_KEY}
```

### 2. Create Your First Scenario

Create `scenarios/login.flowproof.yml`:

```yaml
id: AUTH01
name: User can log in successfully
tags: [smoke, auth]

steps:
  - name: Navigate to login page
    action: goto
    url: /login

  - name: Enter email
    action: fill
    selector: '[data-testid="email"]'
    value: user@example.com

  - name: Enter password
    action: fill
    selector: '[data-testid="password"]'
    value: ${ENV:TEST_PASSWORD}

  - name: Click login button
    action: click
    selector: '[data-testid="submit"]'

  - name: Wait for dashboard
    action: wait
    for: selector
    selector: '[data-testid="dashboard"]'
    state: visible

assertions:
  - type: url
    expected: /dashboard
    comparison: contains
```

### 3. Run Tests

```bash
# Validate configuration and scenarios
flowproof validate

# Run all scenarios
flowproof run

# Run with visible browser
flowproof run --headed
```

---

## Configuration

FlowProof uses a strict YAML configuration file (`flowproof.yml`) with the following sections:

### Complete Configuration Reference

```yaml
version: "1.0"  # Required - only "1.0" accepted

# ─────────────────────────────────────────────────────────────
# PROJECT - Basic project settings
# ─────────────────────────────────────────────────────────────
project:
  name: my-app                    # Required: 1-100 characters
  app_url: http://localhost:3000  # Required: base URL
  scenarios_dir: ./scenarios      # Optional: default ./scenarios

# ─────────────────────────────────────────────────────────────
# RUNNER - Browser and execution settings
# ─────────────────────────────────────────────────────────────
runner:
  browser: chromium               # chromium | firefox | webkit
  headless: true                  # Run without visible browser
  viewport:
    width: 1280
    height: 720
  timeouts:
    default_ms: 30000             # Default timeout for operations
    navigation_ms: 60000          # Page navigation timeout
    action_ms: 10000              # Click, fill, etc. timeout

# ─────────────────────────────────────────────────────────────
# AUTH - Authentication configuration
# ─────────────────────────────────────────────────────────────
auth:
  strategy: session_cookie        # none | session_cookie | jwt | api_key
  roles:
    admin:
      email: admin@example.com
      password: ${ENV:ADMIN_PASSWORD}
    user:
      email: user@example.com
      password: ${ENV:USER_PASSWORD}
  login:
    url: /login
    method: form_submit           # form_submit | api_post
    selectors:
      email: '[data-testid="login-email"]'
      password: '[data-testid="login-password"]'
      submit: '[data-testid="login-submit"]'
      success: '[data-testid="dashboard"]'

# ─────────────────────────────────────────────────────────────
# RESET - State reset strategy
# ─────────────────────────────────────────────────────────────
reset:
  strategy: seed_script           # none | seed_script | api_reset
  before_each_scenario: true
  after_each_scenario: false
  seed:                           # For seed_script strategy
    commands:
      - npm run db:reset
      - npm run db:seed
    timeout_ms: 60000
  api:                            # For api_reset strategy
    method: POST
    url: /api/test/reset
    headers:
      Authorization: Bearer ${ENV:RESET_TOKEN}
    timeout_ms: 60000

# ─────────────────────────────────────────────────────────────
# EVIDENCE - Artifact collection settings
# ─────────────────────────────────────────────────────────────
evidence:
  level: ci_minimal               # ci_minimal | balanced | full
  screenshots:
    on_failure: true
    on_each_step: false
  trace:
    enabled: true
    on_failure_only: true
  video:
    enabled: false

# ─────────────────────────────────────────────────────────────
# SAFETY - Security guards and limits (Required)
# ─────────────────────────────────────────────────────────────
safety:
  allowed_base_urls:              # Required: URL whitelist
    - http://localhost:3000
    - http://127.0.0.1:3000
  require_data_testid: false      # Enforce data-testid selectors
  warn_on_missing_testid: true    # Warn if selectors lack data-testid
  blocked_urls:                   # URL blacklist
    - /admin/destroy
    - /admin/reset-all
  blocked_selectors:              # Selector blacklist
    - '[data-testid="delete-all"]'
    - '[data-testid="danger-zone"]'
  forbid_force_actions: true      # Block Playwright force clicks
  max_scenario_ms: 300000         # 5 minute max per scenario
  max_step_ms: 30000              # 30 second max per step

# ─────────────────────────────────────────────────────────────
# REPORT - Report generation settings
# ─────────────────────────────────────────────────────────────
report:
  output_dir: ./flowproof-reports
  artifacts_dir: ./flowproof-artifacts
  format: both                    # json | html | both
  redact:
    enabled: true
    patterns:
      - password
      - token
      - secret
      - api_key
      - authorization

# ─────────────────────────────────────────────────────────────
# LLM - Gemini AI configuration (Required)
# ─────────────────────────────────────────────────────────────
llm:
  provider: gemini                # Only gemini supported
  api_key: ${GEMINI_API_KEY}
  model: gemini-1.5-pro
  features:
    error_analysis: true          # AI-powered error insights
    selector_hints: true          # Selector improvement suggestions
    run_summaries: true           # Test run summaries
  thresholds:
    min_confidence: 0.7           # Minimum confidence for suggestions
    human_review_below: 0.5       # Flag for human review
```

### Environment Variables

Use `${ENV:VARIABLE_NAME}` syntax to reference environment variables:

```yaml
auth:
  roles:
    admin:
      password: ${ENV:ADMIN_PASSWORD}

llm:
  api_key: ${GEMINI_API_KEY}
```

---

## Writing Scenarios

FlowProof supports two scenario formats:

### Format 1: YAML Files (`*.flowproof.yml`)

```yaml
id: AUTH01                        # Required: 2-4 letters + 2-4 digits
name: User can log in             # Required: 3-120 characters
role: user                        # Optional: defined in auth.roles
tags: [smoke, auth]               # Optional: for filtering
timeout_ms: 60000                 # Optional: scenario timeout

steps:
  - name: Navigate to login
    action: goto
    url: /login
    # ... more steps

assertions:                       # Optional: end-of-scenario checks
  - type: url
    expected: /dashboard
```

### Format 2: Markdown Files (`*.md`)

Embed scenarios in markdown documentation:

```markdown
# Login Test

This scenario tests the login flow.

## Prerequisites
- Valid user credentials

## Test

```flowproof
id: AUTH01
name: User can log in
steps:
  - name: Navigate to login
    action: goto
    url: /login
```

## Expected Results
- User should see the dashboard
```

### Scenario ID Pattern

IDs must match: `^[A-Z]{2,4}[0-9]{2,4}$`

Valid examples: `BK01`, `AUTH123`, `ITEM0001`

---

## Step Actions

### `goto` - Navigate to URL

```yaml
- name: Navigate to login page
  action: goto
  url: /login                     # Required: path or full URL
  wait_until: networkidle         # load | domcontentloaded | networkidle
  timeout_ms: 30000               # Optional: override default
  critical: true                  # Optional: fail scenario on error
  wait_after_ms: 500              # Optional: delay after navigation
```

### `click` - Click Element

```yaml
- name: Click submit button
  action: click
  selector: '[data-testid="submit"]'  # Required: CSS selector
  force: false                    # Blocked if forbid_force_actions=true
  timeout_ms: 10000
  critical: true
  wait_after_ms: 0
```

### `fill` - Enter Text

```yaml
- name: Enter email
  action: fill
  selector: '[data-testid="email"]'   # Required
  value: user@example.com             # Required: supports variables
  clear_first: true                   # Optional: clear field first
  timeout_ms: 10000
  critical: true
```

### `wait` - Wait for Condition

**Wait for selector:**
```yaml
- name: Wait for modal
  action: wait
  for: selector
  selector: '[data-testid="modal"]'
  state: visible                  # visible | hidden | attached | detached
  timeout_ms: 30000
```

**Wait for URL:**
```yaml
- name: Wait for redirect
  action: wait
  for: url
  url: /dashboard
  timeout_ms: 30000
```

**Wait for duration:**
```yaml
- name: Wait for animation
  action: wait
  for: duration
  duration_ms: 500
```

### `assert` - Inline Assertion

```yaml
- name: Verify welcome message
  action: assert
  type: text                      # See assertion types below
  selector: '[data-testid="welcome"]'
  expected: Welcome
  comparison: contains            # equals | contains | starts_with | ends_with | matches
```

**Assertion Types:**

| Type | Requires Selector | Requires Expected | Description |
|------|:-----------------:|:-----------------:|-------------|
| `text` | Yes | Yes | Element text matches |
| `visible` | Yes | No | Element is visible |
| `not_visible` | Yes | No | Element is hidden |
| `exists` | Yes | No | Element exists in DOM |
| `not_exists` | Yes | No | Element doesn't exist |
| `count` | Yes | Yes (number) | Element count matches |
| `url` | No | Yes | Current URL matches |
| `status_code` | No | Yes | Response status (for api_call) |

### `api_call` - HTTP Request

```yaml
- name: Create resource
  action: api_call
  method: POST                    # GET | POST | PUT | PATCH | DELETE
  url: /api/resources
  headers:
    Content-Type: application/json
    Authorization: Bearer ${var.token}
  body:
    name: Test Resource
    type: test
  expect_status: 201              # Assert response status
  store_response: created_resource  # Store for later use
  timeout_ms: 10000
```

Access stored response:
```yaml
- name: Visit created resource
  action: goto
  url: /resources/${var.created_resource.body.id}
```

---

## Variables

### Built-in Variables

| Variable | Description | Example |
|----------|-------------|---------|
| `${DATE}` | Current date (YYYY-MM-DD) | 2025-01-08 |
| `${TIME}` | Current time (HH:MM:SS) | 14:30:45 |
| `${NOW}` | ISO 8601 timestamp | 2025-01-08T14:30:45.123Z |
| `${UUID}` | Random UUID v4 | a1b2c3d4-e5f6-... |
| `${RANDOM:n}` | Random alphanumeric (n chars) | 847293 |
| `${ENV:NAME}` | Environment variable | Value of NAME |

### Runtime Variables

Store and access API responses:

```yaml
steps:
  - name: Create item
    action: api_call
    method: POST
    url: /api/items
    body: { name: "Test" }
    store_response: created_item

  - name: Navigate to item
    action: goto
    url: /items/${var.created_item.body.id}

  - name: Verify name
    action: assert
    type: text
    selector: '[data-testid="name"]'
    expected: ${var.created_item.body.name}
```

### Variable Access Patterns

```yaml
# Simple
${DATE}
${UUID}
${ENV:API_KEY}

# JSON path (from stored responses)
${var.response_name.body.field}
${var.response_name.body.nested.deep}
${var.response_name.body.items.0.id}
${var.response_name.status}
```

---

## Safety System

FlowProof includes multiple safety mechanisms to prevent destructive actions:

### URL Whitelisting (Required)

```yaml
safety:
  allowed_base_urls:
    - http://localhost:3000
    - https://staging.example.com
```

All `goto` and `api_call` URLs must match an allowed base URL.

### URL Blacklisting

```yaml
safety:
  blocked_urls:
    - /admin/destroy
    - /admin/reset-all
    - /api/dangerous
```

### Selector Blacklisting

```yaml
safety:
  blocked_selectors:
    - '[data-testid="delete-all"]'
    - '[data-testid="danger-zone"]'
    - '.destructive-action'
```

### Data-TestID Enforcement

```yaml
safety:
  require_data_testid: true       # All selectors must use data-testid
  warn_on_missing_testid: true    # Warn if selectors lack data-testid
```

### Force Action Blocking

```yaml
safety:
  forbid_force_actions: true      # Block Playwright force:true clicks
```

### Timeout Limits

```yaml
safety:
  max_scenario_ms: 300000         # 5 minutes per scenario
  max_step_ms: 30000              # 30 seconds per step
```

---

## Error Classification

FlowProof categorizes errors by priority for clear diagnosis:

| Priority | Category | Description |
|:--------:|----------|-------------|
| 1 | **SAFETY** | Security violations, blocked URLs/selectors |
| 2 | **RESET** | State reset failures |
| 3 | **AUTH** | Authentication/login failures |
| 4 | **NETWORK** | Network/API errors |
| 5 | **NAVIGATION** | Page navigation failures |
| 6 | **SELECTOR** | Element not found or ambiguous |
| 7 | **ACTIONABILITY** | Element not visible/enabled/interactable |
| 8 | **ASSERTION** | Test assertion failures |
| 9 | **TIMEOUT** | Operation timeouts |
| 10 | **UNKNOWN** | Unclassified errors |

### Outcome Mapping

Errors map to test outcomes:

- **PASSED** - No errors
- **FAILED_TEST_BUG** - Config, Scenario, Variable errors (fix your test)
- **FAILED_APP_BUG** - Navigation, Selector, Actionability, Assertion, Timeout (fix your app)
- **FAILED_ENVIRONMENT** - Reset, Auth, Network (environment issue)
- **BLOCKED** - Safety errors (execution denied)

---

## Reports & Evidence

### Output Structure

```
./flowproof-reports/<run_id>/
├── report.json           # Detailed JSON report
├── report.html           # Interactive HTML report
└── artifacts/
    ├── screenshots/      # Failure screenshots
    ├── traces/           # Playwright traces
    └── videos/           # Recordings (if enabled)
```

### Evidence Levels

| Level | Screenshots | Traces | Video |
|-------|-------------|--------|-------|
| `ci_minimal` | On failure only | On failure only | Disabled |
| `balanced` | On failure | Always | Disabled |
| `full` | Every step | Always | Enabled |

### Report Redaction

Sensitive data is automatically redacted:

```yaml
report:
  redact:
    enabled: true
    patterns:
      - password
      - token
      - secret
      - api_key
      - authorization
```

---

## CLI Reference

### `flowproof validate`

Validate configuration and scenarios without execution.

```bash
flowproof validate [options]

Options:
  -c, --config <path>   Path to flowproof.yml (default: ./flowproof.yml)
```

### `flowproof run`

Execute test scenarios.

```bash
flowproof run [options]

Options:
  -c, --config <path>      Path to flowproof.yml (default: ./flowproof.yml)
  -t, --tags <tags...>     Run scenarios with specific tags
  -s, --scenario <id>      Run specific scenario by ID
  --headed                 Run browser in headed mode
```

### Exit Codes

| Code | Meaning |
|:----:|---------|
| 0 | All scenarios passed |
| 1 | Validation or configuration error |
| 2 | At least one scenario failed |
| 3 | Safety gate denied execution |

### Usage Examples

```bash
# Validate all configuration and scenarios
flowproof validate

# Run all scenarios
flowproof run

# Run with visible browser window
flowproof run --headed

# Run only smoke tests
flowproof run --tags smoke

# Run a specific scenario
flowproof run --scenario AUTH01

# Run multiple tags
flowproof run --tags smoke auth

# Use custom config file
flowproof run --config ./config/test.flowproof.yml
```

---

## Examples

### Login Flow

```yaml
# scenarios/login.flowproof.yml
id: AUTH01
name: User can log in successfully
role: user
tags: [smoke, auth]

steps:
  - name: Navigate to login page
    action: goto
    url: /login
    wait_until: networkidle

  - name: Enter email
    action: fill
    selector: '[data-testid="login-email"]'
    value: user@example.com

  - name: Enter password
    action: fill
    selector: '[data-testid="login-password"]'
    value: ${ENV:TEST_PASSWORD}

  - name: Click login button
    action: click
    selector: '[data-testid="login-submit"]'

  - name: Wait for dashboard
    action: wait
    for: selector
    selector: '[data-testid="dashboard"]'
    state: visible

assertions:
  - type: url
    expected: /dashboard
    comparison: contains
  - type: visible
    selector: '[data-testid="user-menu"]'
```

### API Integration with Variable Storage

```yaml
# scenarios/api-integration.flowproof.yml
id: API01
name: API call with variable storage
role: admin
tags: [api, integration]

steps:
  - name: Create resource via API
    action: api_call
    method: POST
    url: /api/resources
    headers:
      Content-Type: application/json
    body:
      name: Test Resource ${UUID}
      type: test
    expect_status: 201
    store_response: created_resource

  - name: Navigate to resource page
    action: goto
    url: /resources/${var.created_resource.body.id}
    wait_until: networkidle

  - name: Verify resource displayed
    action: assert
    type: text
    selector: '[data-testid="resource-name"]'
    expected: ${var.created_resource.body.name}
    comparison: equals

  - name: Delete resource via API
    action: api_call
    method: DELETE
    url: /api/resources/${var.created_resource.body.id}
    expect_status: 204
```

### Markdown Scenario

```markdown
# Create Item Flow

This scenario tests the item creation workflow.

## Prerequisites
- User must be logged in
- Database should have at least one category

## Test Case

```flowproof
id: ITEM01
name: User can create a new item
role: user
tags: [smoke, items, crud]

steps:
  - name: Navigate to items page
    action: goto
    url: /items
    wait_until: networkidle

  - name: Click new item button
    action: click
    selector: '[data-testid="new-item-btn"]'

  - name: Wait for form modal
    action: wait
    for: selector
    selector: '[data-testid="item-form"]'
    state: visible

  - name: Enter item name
    action: fill
    selector: '[data-testid="item-name"]'
    value: Test Item ${RANDOM:6}

  - name: Submit form
    action: click
    selector: '[data-testid="submit-item"]'

  - name: Wait for success message
    action: wait
    for: selector
    selector: '[data-testid="success-toast"]'
    state: visible

assertions:
  - type: visible
    selector: '[data-testid="success-toast"]'
  - type: text
    selector: '[data-testid="success-toast"]'
    expected: Item created
    comparison: contains
```

## Expected Behavior
- Form should validate input fields
- Success toast should appear after creation
```

---

## v1 Limitations

The following features are explicitly excluded from v1:

- AI-generated steps or self-healing selectors
- Parallel execution (single worker only)
- Advanced auth (OAuth, MFA, captcha, SSO)
- Iframes, multi-tab, downloads, clipboard
- Scenario includes/imports
- Direct database assertions

---

## License

MIT
