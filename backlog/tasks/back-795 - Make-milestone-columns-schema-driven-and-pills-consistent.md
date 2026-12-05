---
id: BACK-795
title: Make milestone columns schema-driven and pills consistent
status: Done
assignee:
  - '@codex'
created_date: '2026-12-05T04:23:00Z'
updated_date: '2026-12-05T05:05:00Z'
labels: []
dependencies: []
references:
  - src/web/components/MilestonesPage.tsx
  - src/web/components/TaskList.tsx
modified_files:
  - src/web/components/task-table-layout.ts
  - src/web/components/schema/TaskDisplayTitle.tsx
  - src/web/components/MilestoneTaskRow.tsx
  - src/web/components/MilestonesPage.tsx
  - src/web/components/TaskList.tsx
  - src/web/components/schema/EnumBadge.tsx
  - src/web/components/TaskColumn.tsx
  - src/web/components/Board.tsx
  - src/web/components/InitializationScreen.tsx
  - src/web/components/TaskTypeBadge.tsx
  - src/web/components/ProjectBadge.tsx
  - src/web/components/schema/LanguagePill.tsx
  - src/test/web-milestone-columns-pills.test.tsx
ordinal: 403000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Milestone rows hardcode Status and Priority despite the declared milestone row schema. Expanded milestone cards lack table headers, and suppressed rounded-full styling plus fixed badge widths make pills inconsistent or wrap long statuses.

Implementation plan: Share field widths, pill classes, and task field resolution across the two views. Drive milestone headers and rows from one schema-derived column layout, keep the existing view-specific colors, and add focused rendering tests. Run requested checks and browser review, then simplify and finalize.

Implementation summary: Milestone task tables now share schema-derived columns, one header, field resolution, and responsive widths. Status and priority pills use one rounded, centered, nonwrapping style. Verification: 105 focused tests and five added tests passed; check:types, tsc --noEmit, Biome check, and diff check passed. The full suite ran with 3,452 passed, 46 skipped, and 3 unrelated Nix failures because this host lacks patched Node.js 26.12.1. Browser review confirmed Board, All Tasks, and Milestones in both light and dark mode. The task log command could not record this because task-schema.yml has no configured users.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- SECTION:ACCEPTANCE:BEGIN -->
- [x] #1 Milestone task tables use declared visible row fields in schema order, with shared aligned headers in Unassigned and expanded cards.
- [x] #2 Custom values, translation fields, overdue fields, and completed task styling render correctly without changing task interactions.
- [x] #3 Status and priority pills share one rounded, centered, nonwrapping style and columns expand for configured labels in both task views.
- [x] #4 Relevant checks pass; the full Bun suite is run and its result recorded; Board, All Tasks, and Milestones are visually verified in light and dark mode.
<!-- SECTION:ACCEPTANCE:END -->
