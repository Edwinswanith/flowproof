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
timeout_ms: 120000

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

  - name: Enter item description
    action: fill
    selector: '[data-testid="item-description"]'
    value: Created by FlowProof at ${NOW}

  - name: Select category
    action: click
    selector: '[data-testid="category-select"]'

  - name: Choose first category
    action: click
    selector: '[data-testid="category-option"]:first-child'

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
- User should be redirected to item details page
