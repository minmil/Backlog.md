---
id: BACK-804
title: Redesign task detail with Updates and History
status: Done
assignee:
  - '@codex'
created_date: '2026-12-06T02:02:00Z'
updated_date: '2026-12-06T03:55:00Z'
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
  - src/web/components/schema/FieldInput.tsx
  - src/web/components/schema/SchemaSidebar.tsx
  - src/web/components/schema/EnumBadge.tsx
  - src/web/components/schema/FieldValue.tsx
  - src/web/components/Modal.tsx
  - src/web/components/schema/TaskUpdates.tsx
  - src/web/components/schema/TaskHistory.tsx
  - src/web/components/TaskDetailsModal.tsx
  - src/web/components/schema/SchemaSections.tsx
  - src/web/components/schema/SectionBlock.tsx
  - src/web/components/TaskRelationshipTree.tsx
  - src/test/web-task-details-modal-demote.test.tsx
  - src/test/web-task-details-modal-subtasks.test.tsx
  - src/test/web-schema-task-modal.test.tsx
  - src/test/web-dependency-cleanup-notice.test.tsx
  - src/test/web-task-detail-deeplink.test.tsx
  - src/test/web-task-details-modal-keyboard-shortcuts.test.tsx
  - src/test/web-task-details-modal-unsaved-navigation.test.tsx
  - src/test/web-dependency-graph-section.test.tsx
  - src/test/field-registry.test.ts
  - src/test/cli-plain-create-edit.test.ts
  - src/test/task-frontmatter-preservation.test.ts
  - src/test/cli-task-view-edit.test.ts
  - scripts/verify-html-snapshot.mjs
  - src/test/cli-field-shortcuts.test.ts
  - src/test/cli-plain-output.test.ts
ordinal: 412000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The task detail modal needs a compact, language-aware layout, a clear separation of human Updates from automatic History, and a sectioned property layout. Client Tracker is private test data and must not be copied into the published source. Implement the approved design plan on tasks/design-feedback in reviewable workstream commits.

Implementation plan: (1) Extend task schema with ordered task_detail.field_sections, an update section for human notes, and a system-owned history section; preserve legacy log reading. (2) Write one automatic history event per real mutation using the same timestamp as updated_date, group configured tracked field changes, and keep human update commands separate. (3) Migrate Client Tracker locally by partitioning auto log entries from human entries, preserving user changes and never copying data into this repo. (4) Rebuild modal header, content, properties, relationship map/list, and existing edit actions around the new layout; use existing language registry, FieldInput, and API operations. (5) Reuse Tailwind and EnumBadge for neutral dot pills, verify due-day math, light/dark and narrow layouts, update fictional example/docs, test and commit after each workstream.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- SECTION:ACCEPTANCE:BEGIN -->
- [x] #1 Task detail renders the compact header, language-aware content, sectioned properties, and accessible view/edit flows
- [x] #2 Human Updates and automatic History are distinct across CLI, browser, schema, serialization, and snapshot behavior
- [x] #3 Client Tracker task and config data migrate without publishing sensitive content; fictional example documents the new configuration
- [x] #4 Relationship map and list retain parent, subtasks, dependencies, dependents, and clickable navigation with bounded map size
- [x] #5 Neutral dot pills, relative due dates, responsive layout, and meaningful tests match the accepted design
<!-- SECTION:ACCEPTANCE:END -->

## Log

<!-- SECTION:LOG:BEGIN -->
author: @codex
date: 2026-12-06
created: 2026-12-06T03:55:25.840Z
---
Implemented sectioned detail and history schema, separated human Updates from grouped automatic History, migrated the private Client Tracker corpus locally, redesigned the task modal and relationship map, and verified the focused schema, CLI, snapshot, and UI regressions.
---
<!-- SECTION:LOG:END -->
