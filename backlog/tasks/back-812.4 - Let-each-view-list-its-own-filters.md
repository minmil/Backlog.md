---
id: BACK-812.4
title: Let each view list its own filters
status: Done
assignee:
  - '@claude'
created_date: '2026-12-17T01:06:00Z'
updated_date: '2026-12-17T02:10:00Z'
labels: []
dependencies: []
modified_files:
  - src/schema/index.ts
  - src/schema/types.ts
  - src/utils/task-filters.ts
  - src/web/hooks/useTaskFilters.ts
  - src/web/components/schema/TaskFilterDock.tsx
  - src/web/components/BoardPage.tsx
  - src/web/components/TaskList.tsx
  - src/web/components/Statistics.tsx
  - src/server/index.ts
  - src/web/snapshot-backend.ts
  - src/test/web-shared-filter-navigation.test.tsx
  - src/test/task-filters.test.ts
  - src/test/web-filters-cross-view.test.tsx
  - src/test/task-schema.test.ts
  - src/guidelines/task-schema.md
  - docs/examples/operations-tracker-schema.yml
parent_task_id: BACK-812
type: enhancement
ordinal: 423000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
BACK-807 replaced the per-view filter lists with one `ui.task_filters` list shared by the Board, All Tasks and Statistics. A schema may still carry the older `ui.board.filters`, `ui.task_list.filters` and `ui.statistics.filters`, but only instead of `task_filters`, and the browser merges them into one list.

The owner finds a status filter useless on the board, where status is the columns, and useful in All Tasks. Which filters a view offers must be configurable per view.

Proposed and awaiting the owner's approval:

- Keep both forms and give them one clear meaning: `ui.task_filters` is the list for every view that has no list of its own, and a view's own `filters` list replaces it for that view. No new schema key is needed.
- No option to choose between one value and several. Every choice filter takes several values with checkboxes and is / is not, which the owner judged the better default; a second control style would be a second implementation without a proven need.

This stays generic: it names views and fields, not any project's conventions.

Verification:
- One helper, filterKeys(schema, view), gives a view its own filters list or else task_filters. Each view reads, writes and resets only its own keys; the saved selection keeps every view's keys. The schema validates each list under its own path; the merge and the "not both" error are gone.
- Tests: task-filters (12), web-filters-cross-view (8, including a board without status: a status picked in All Tasks is neither offered nor applied there, and Reset on the board clears only its own filters), task-schema (per-view lists, both forms, per-path errors, overdue), task-schema-guide. Web, filter, schema and snapshot tests: 524 pass, 5 fail (the history_group tests that fail before BACK-812).
- backlog schema validate on a scratch project reports ui.board.filters: Unknown field side and the overdue rule, and ui.task_list.filters for title (cannot be filtered) and modified_files (hidden). It accepts overdue in ui.board.filters once a date field has overdue_when.
- Browser at :6421 with client-tracker (board list without status, All Tasks list with status): one link gives 10 on the board (assignee only) and 8 on All Tasks (assignee and status is not Closed). The board has no status control; Reset there removed only assignee. Statistics has no list in this schema, so it shows no filters and 100 tasks, and the selection stays in the link.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- SECTION:ACCEPTANCE:BEGIN -->
- [x] #1 ui.task_filters is the filter list of every view without its own list; ui.board.filters, ui.task_list.filters and ui.statistics.filters each replace it for that view; a schema may use both forms together
- [x] #2 A schema with only per-view lists gives each view its own list, no longer the merged one; a view with no list at all offers no filters
- [x] #3 A view applies and shows only the filters it lists; a selection on a field the view does not list is ignored there and kept for the views that list it
- [x] #4 Reset filters clears the filters of the current view only
- [x] #5 backlog schema validate reports unknown, hidden and unfilterable fields under the list they are in, and accepts overdue in a per-view list
- [x] #6 The schema guide and its examples describe the shared list and the per-view lists, and no longer tell the reader to move per-view lists into task_filters
- [x] #7 Automated tests cover a schema where the board omits status and All Tasks lists it: the board neither offers nor applies a status selection made in All Tasks
<!-- SECTION:ACCEPTANCE:END -->
