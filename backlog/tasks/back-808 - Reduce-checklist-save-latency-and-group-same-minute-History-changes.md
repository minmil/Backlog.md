---
id: BACK-808
title: Reduce checklist save latency and group same-minute History changes
status: Done
assignee:
  - '@maxime'
created_date: '2026-12-14T07:37:00Z'
updated_date: '2026-12-14T10:20:00Z'
labels: []
dependencies: []
references:
  - src/web/components/TaskDetailsModal.tsx
  - src/web/App.tsx
  - src/web/components/schema/TaskHistory.tsx
  - src/core/backlog.ts
modified_files:
  - src/test/web-schema-task-modal.test.tsx
  - src/test/schema-sections.test.ts
  - src/core/backlog.ts
  - src/web/components/schema/TaskHistory.tsx
  - src/web/components/TaskDetailsModal.tsx
  - src/web/App.tsx
type: bug
ordinal: 415000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Checking Release items or Acceptance criteria briefly stalls the browser and appends one generic System update per click. Keep checklist feedback responsive, refresh only the affected task view when possible, and summarize automatic History changes made in the same minute.

Implementation plan: Reproduce the checklist click delay against a disposable project. Use the PATCH response to update the open task and the visible task row without starting a full refresh. Record meaningful checklist History details while retaining the existing tracked-field scope. Group automatic updates by minute in the History UI, preserving expandable details. Verify focused tests and the browser timing probe.

Additional finding: unchanged sequence references still caused a full task/draft/archive scan on every checklist write. Sequence validation now loads that corpus only for assignment or uniqueness checks. Task-change notifications no longer refetch the unchanged schema.

Verification: 26 focused modal/section tests pass, sequence behavior tests pass, type check and build pass, and the two-click headless browser probe passes on disposable data. Checkbox feedback measured 6-14 ms and save readiness 212-223 ms. Incremental search/detail refresh still runs for change notifications so other browser sessions stay current.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- SECTION:ACCEPTANCE:BEGIN -->
- [x] #1 Checklist toggles remain responsive and update the board or list without a full data reload per click
- [x] #2 Automatic History changes in the same minute appear as one count with details available
- [x] #3 History avoids generic System update wording for checklist changes
<!-- SECTION:ACCEPTANCE:END -->
