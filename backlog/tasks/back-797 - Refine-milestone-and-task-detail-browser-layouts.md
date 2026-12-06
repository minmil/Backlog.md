---
id: BACK-797
title: Refine milestone and task detail browser layouts
status: Done
assignee:
  - '@codex'
created_date: '2026-12-05T13:02:00Z'
updated_date: '2026-12-05T13:19:00Z'
labels: []
dependencies: []
references:
  - src/web/components/MilestonesPage.tsx
  - src/web/components/TaskList.tsx
  - src/web/components/TaskDetailsModal.tsx
modified_files:
  - src/schema/types.ts
  - src/schema/index.ts
  - src/schema/default-task-schema.yml
  - backlog/task-schema.yml
  - docs/examples/operations-tracker-schema.yml
  - README.md
  - src/web/components/TaskList.tsx
  - src/web/components/MilestonesPage.tsx
  - src/web/components/MilestoneTaskRow.tsx
  - src/web/components/TaskDetailsModal.tsx
  - src/web/components/TaskRelationshipTree.tsx
  - src/test/web-task-list-table-width.test.tsx
  - src/test/task-schema.test.ts
  - src/test/web-milestone-columns-pills.test.tsx
  - src/test/web-task-details-modal-subtasks.test.tsx
  - src/web/components/schema/SchemaSidebar.tsx
ordinal: 405000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Browser review found excessive ID width, clipped titles, overflowing plain-text tech actions, a cramped All Tasks title, duplicated due dates, and a dense detail sidebar. The same review requested configurable frozen task columns, a clearer relationship view, and the configured client reference in the task header. Implementation plan: size milestone columns from loaded task values, render tech action with the existing pill style, expose a frozen-column prefix in the schema, clarify task-list and detail presentation, and place a navigable relationship tree after task content.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- SECTION:ACCEPTANCE:BEGIN -->
- [x] #1 Milestone task tables fit the current ID range and tech-action values while giving titles a useful bounded width.
- [x] #2 All Tasks titles have more space, show the due date only in its configured column, and configured frozen columns remain visible during horizontal scrolling.
- [x] #3 Task detail header shows the configured sequence ID, detail fields read in a clear order, and a navigable relationship tree below task content shows hierarchy and dependencies with ID, title, and status.
- [x] #4 Schema examples and documentation explain the frozen-column setting; relevant browser, schema, type, and formatting checks pass.
<!-- SECTION:ACCEPTANCE:END -->
