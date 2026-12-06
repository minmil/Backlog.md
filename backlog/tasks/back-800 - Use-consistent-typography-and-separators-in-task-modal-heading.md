---
id: BACK-800
title: Use consistent typography and separators in task modal heading
status: Done
assignee:
  - '@codex'
created_date: '2026-12-05T13:58:00Z'
updated_date: '2026-12-05T14:02:00Z'
labels: []
dependencies: []
references:
  - src/web/components/TaskDetailsModal.tsx
modified_files:
  - src/web/components/TaskDetailsModal.tsx
  - src/test/web-task-details-modal-subtasks.test.tsx
type: enhancement
ordinal: 408000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The task detail heading shows the internal ID, configured client-facing ID, and title with different type sizes and mixed punctuation. This makes the identifiers harder to scan in the browser modal.

Implementation plan: Keep the modal heading font inherited from its h2 for every segment. Render the configured card ID only when it has a distinct value, with a vertical bar between each visible segment. Update focused modal tests and inspect the result in the running browser.

Verification: Focused modal suite passed (11 tests), type checking and Biome check passed, and the browser measured both the modal heading and configured card ID at 16px. The displayed heading read T-2 | OKA-001 | Correct the Okasan risk-report period label.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- SECTION:ACCEPTANCE:BEGIN -->
- [x] #1 The internal ID, configured card ID, and title use the same font size in the modal heading
- [x] #2 Visible heading parts are separated by vertical bars, including when the configured card ID is absent
- [x] #3 Modal heading behavior is covered by focused tests and verified in the browser
<!-- SECTION:ACCEPTANCE:END -->
