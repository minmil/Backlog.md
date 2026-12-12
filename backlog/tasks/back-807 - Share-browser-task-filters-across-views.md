---
id: BACK-807
title: Share browser task filters across views
status: Done
assignee:
  - '@codex'
created_date: '2026-12-12T06:51:00Z'
updated_date: '2026-12-12T13:52:00Z'
labels: []
dependencies: []
references:
  - src/schema/index.ts
  - src/web/components/BoardPage.tsx
  - src/web/components/TaskList.tsx
  - src/web/components/Statistics.tsx
modified_files:
  - src/schema/types.ts
  - src/schema/index.ts
  - backlog/task-schema.yml
  - src/schema/default-task-schema.yml
  - docs/examples/operations-tracker-schema.yml
  - src/web/components/schema/useSharedFilterParams.ts
  - src/web/components/schema/TaskFilterDock.tsx
  - src/web/components/Board.tsx
  - src/web/components/BoardPage.tsx
  - src/web/components/TaskList.tsx
  - src/web/components/Statistics.tsx
  - src/web/lib/api.ts
  - src/server/index.ts
  - src/test/task-schema.test.ts
  - src/test/web-board-filters.test.tsx
  - src/test/web-task-list-table-width.test.tsx
  - src/test/web-task-project.test.tsx
  - src/test/web-statistics-filters.test.tsx
  - src/guidelines/task-schema.md
  - src/web/snapshot-backend.ts
  - src/test/web-shared-filter-navigation.test.tsx
  - src/test/web-task-list-labels-menu.test.tsx
  - src/test/web-task-detail-deeplink.test.tsx
ordinal: 414000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Kanban, All Tasks, and Statistics defined and stored filters separately. Provide one visible, schema-configured filter dock for those task views while leaving unrelated surfaces unfiltered.

Implementation: 1. Add one ordered ui.task_filters list and validate it, with older per-view lists combined as a compatibility fallback. 2. Persist selections across task-view navigation and reload while preserving filter deep links. 3. Render the same dock with a visible Reset filters button on Kanban, All Tasks, and Statistics. 4. Apply status exclusion, overdue, and declared field filters consistently. 5. Document the new config, verify it against the private client tracker without rewriting private data, test navigation and filtering, and review the public diff for sensitive data.

Verification: 109 focused tests pass. Type check, Biome check, build, and diff check pass. The private client-tracker schema parses, and its live statistics endpoint returned 100 tasks unfiltered and 57 with a status filter. The broad source suite ran 3,446 tests with 3,442 passes; its four failures were from code changed while the suite ran, and all four cases pass in the final focused run. Local desktop browser access was unavailable, so a visual pass remains.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- SECTION:ACCEPTANCE:BEGIN -->
- [x] #1 Configured task filters appear in one shared dock on every supported task view, in the same order and with the same options
- [x] #2 Filter selections carry across supported task views and browser navigation; reset clears them visibly and predictably
- [x] #3 Views without the shared dock do not silently apply carried filters
- [x] #4 Existing task-list filter capabilities remain usable or have a clear equivalent in the shared dock
- [x] #5 Schema validation, documentation, and browser regression tests cover the shared configuration and filter behavior
<!-- SECTION:ACCEPTANCE:END -->
