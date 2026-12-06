---
id: BACK-796
title: Clarify UI schema layout names and honor milestone columns
status: Done
assignee:
  - '@codex'
created_date: '2026-12-05T11:08:00Z'
updated_date: '2026-12-05T12:33:00Z'
labels: []
dependencies: []
references:
  - src/schema/index.ts
  - src/web/components/MilestonesPage.tsx
  - src/web/components/schema/SchemaSidebar.tsx
modified_files:
  - src/schema/types.ts
  - src/schema/index.ts
  - src/schema/default-task-schema.yml
  - docs/examples/operations-tracker-schema.yml
  - src/web/components/TaskCard.tsx
  - src/web/components/MilestonesPage.tsx
  - src/web/components/MilestoneTaskRow.tsx
  - src/web/components/schema/SchemaSidebar.tsx
  - src/test/web-schema-board-card.test.tsx
  - src/test/web-task-project.test.tsx
  - src/test/task-schema.test.ts
  - src/test/status-outcome.test.ts
  - src/test/web-milestone-columns-pills.test.tsx
  - backlog/task-schema.yml
  - README.md
ordinal: 404000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The UI schema uses ambiguous row and order names, and milestone task tables prepend ID and Title even when the configured field sequence says otherwise. This makes a client-specific layout hard to understand and trust. Implementation plan: name card field selection, milestone task columns, and task detail field order for their actual roles; keep legacy config keys readable; render milestone fields strictly in configured order; document the semantics and verify with schema and UI tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- SECTION:ACCEPTANCE:BEGIN -->
- [x] #1 Canonical UI schema names make card fields, milestone task columns, and task detail field ordering clear; existing schema files still load or report a precise migration error.
- [x] #2 Milestone task table headers and cells follow configured columns exactly, including explicit ID and Title positions and omission.
- [x] #3 Task detail field order remains an ordering preference that appends unlisted visible fields; documentation and tests explain this behavior.
- [x] #4 Relevant schema, browser, type, and formatting checks pass, and the equivalent user configuration is supplied.
<!-- SECTION:ACCEPTANCE:END -->
