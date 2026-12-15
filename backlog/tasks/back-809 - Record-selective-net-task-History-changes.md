---
id: BACK-809
title: Record selective net task History changes
status: Done
assignee:
  - '@maxime'
created_date: '2026-12-14T11:17:00Z'
updated_date: '2026-12-14T12:09:00Z'
labels: []
dependencies: []
references:
  - src/schema/types.ts
  - src/schema/index.ts
  - src/core/backlog.ts
  - src/markdown/sections.ts
  - src/web/components/TaskDetailsModal.tsx
modified_files:
  - src/test/task-schema.test.ts
  - src/test/schema-sections.test.ts
  - src/schema/types.ts
  - src/schema/index.ts
  - src/core/backlog.ts
  - src/guidelines/task-schema.md
  - docs/examples/operations-tracker-schema.yml
  - src/markdown/sections.ts
  - src/types/index.ts
  - src/web/lib/api.ts
  - src/server/index.ts
  - src/web/components/TaskDetailsModal.tsx
  - src/test/web-schema-task-modal.test.tsx
  - src/web/components/schema/TaskHistory.tsx
  - src/test/server-schema-api.test.ts
  - src/test/cli-task-view-edit.test.ts
  - src/test/task-frontmatter-preservation.test.ts
type: enhancement
ordinal: 416000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Automatic History currently writes a generic event for untracked edits and records every checklist click. Allow fields and task sections to opt in to tracking, show their actual previous and final state, and collapse reversible edits into the net change of one editing group.

Implementation plan: Extend section definitions with an opt-in tracking flag and document its use. Remove generic automatic History updates. Compute tracked field and section differences from stored before/after values and display them as old → new. After the editing-group choice is settled, coalesce repeated writes at the shared task-write seam so reversals leave no net History entry while each task save remains durable. Verify browser and CLI paths with focused tests.

Editing group decision: a browser task-detail session gets an opaque group ID. Each edit still saves immediately. The shared write path merges tracked changes for the same task and group into one before → current History entry, removing it when the net state returns to its original value. A different task opening or closing the detail starts a new group; CLI writes remain one group per command.

Verification: 48 focused schema, core, and modal tests; 7 server API tests; 27 CLI and atomic edit tests; 10 frontmatter tests; type check, build, Biome, and git diff check passed. A wider suite run was stopped after over 140 test files; its only recorded failures were three update-nix tests requiring patched Node 26.12.1. Task-detail grouping follows the confirmed one-session choice. The project schema has no configured log author, so this verification is recorded here.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- SECTION:ACCEPTANCE:BEGIN -->
- [x] #1 Only configured fields and sections create automatic History changes; creation remains identifiable
- [x] #2 Tracked changes show accurate previous and final values, including checklist state
- [x] #3 Checking and then unchecking an item within one editing group leaves no History change for that item
- [x] #4 Browser, CLI, and other write paths preserve task data and consistent History semantics
<!-- SECTION:ACCEPTANCE:END -->
