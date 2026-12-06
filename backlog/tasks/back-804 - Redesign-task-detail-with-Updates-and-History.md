---
id: BACK-804
title: Redesign task detail with Updates and History
status: In Progress
assignee:
  - '@codex'
created_date: '2026-12-06T02:02:00Z'
updated_date: '2026-12-06T02:36:00Z'
labels: []
dependencies: []
references:
  - src/schema/index.ts
  - src/markdown/sections.ts
  - src/core/backlog.ts
  - src/web/components/TaskDetailsModal.tsx
  - src/web/components/schema/SchemaSidebar.tsx
modified_files:
  - src/schema/types.ts
  - src/schema/index.ts
  - src/markdown/sections.ts
  - src/schema/default-task-schema.yml
  - docs/examples/operations-tracker-schema.yml
  - src/test/task-schema.test.ts
  - src/core/backlog.ts
  - src/server/index.ts
  - src/web/lib/api.ts
  - src/web/snapshot-backend.ts
  - src/markdown/parser.ts
  - src/cli.ts
  - src/test/schema-sections.test.ts
ordinal: 412000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The task detail modal needs a compact, language-aware layout, a clear separation of human Updates from automatic History, and a sectioned property layout. Client Tracker is private test data and must not be copied into the published source. Implement the approved design plan on tasks/design-feedback in reviewable workstream commits.

Implementation plan: (1) Extend task schema with ordered task_detail.field_sections, an update section for human notes, and a system-owned history section; preserve legacy log reading. (2) Write one automatic history event per real mutation using the same timestamp as updated_date, group configured tracked field changes, and keep human update commands separate. (3) Migrate Client Tracker locally by partitioning auto log entries from human entries, preserving user changes and never copying data into this repo. (4) Rebuild modal header, content, properties, relationship map/list, and existing edit actions around the new layout; use existing language registry, FieldInput, and API operations. (5) Reuse Tailwind and EnumBadge for neutral dot pills, verify due-day math, light/dark and narrow layouts, update fictional example/docs, test and commit after each workstream.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- SECTION:ACCEPTANCE:BEGIN -->
- [ ] #1 Task detail renders the compact header, language-aware content, sectioned properties, and accessible view/edit flows
- [ ] #2 Human Updates and automatic History are distinct across CLI, browser, schema, serialization, and snapshot behavior
- [ ] #3 Client Tracker task and config data migrate without publishing sensitive content; fictional example documents the new configuration
- [ ] #4 Relationship map and list retain parent, subtasks, dependencies, dependents, and clickable navigation with bounded map size
- [ ] #5 Neutral dot pills, relative due dates, responsive layout, and meaningful tests match the accepted design
<!-- SECTION:ACCEPTANCE:END -->
