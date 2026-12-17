---
id: BACK-812.3
title: Apply task filters through one shared model with is / is not
status: Done
assignee:
  - '@claude'
created_date: '2026-12-17T01:06:00Z'
updated_date: '2026-12-17T11:49:00Z'
labels: []
dependencies: []
modified_files:
  - src/utils/task-filters.ts
  - src/web/hooks/useTaskFilters.ts
  - src/web/components/schema/useSharedFilterParams.ts
  - src/web/components/schema/TaskFilterDock.tsx
  - src/web/components/Board.tsx
  - src/web/components/BoardPage.tsx
  - src/web/components/TaskList.tsx
  - src/test/web-board-batch-move.test.tsx
  - src/web/App.tsx
  - src/core/milestones.ts
  - src/web/utils/milestones.ts
  - src/web/components/Statistics.tsx
  - src/web/lib/api.ts
  - src/server/index.ts
  - src/web/snapshot-backend.ts
  - src/test/task-filters.test.ts
  - src/test/web-statistics-filters.test.tsx
  - src/test/server-statistics-endpoint.test.ts
  - src/test/web-task-detail-deeplink.test.tsx
  - src/test/web-task-list-labels-menu.test.tsx
  - src/test/web-board-filters.test.tsx
  - src/test/web-task-project.test.tsx
  - src/schema/default-task-schema.yml
  - docs/examples/operations-tracker-schema.yml
  - src/guidelines/task-schema.md
  - src/test/task-schema.test.ts
  - src/test/web-filters-cross-view.test.tsx
  - src/test/web-view-row.test.tsx
parent_task_id: BACK-812
type: enhancement
ordinal: 422000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The browser applies the same filters in three ways. The Board filters in its own client code. All Tasks sends status, excluded status, priority and labels to the search endpoint and filters every other field in separate client code. Statistics sends `where` conditions that the server checks with the field registry, the same code the CLI `--where` option uses.

The three disagree at the edges:

- "Unassigned" appears to match nothing in All Tasks, because the value is split into a list before the check for it (read in the code, not yet reproduced).
- All Tasks treats a task on an archived milestone as having no milestone; the Board does not.
- For a field with several values, All Tasks needs the task value to be a list; the Board also accepts a single value.

Excluding values exists only for status, as the separate `exclude_status` filter. The owner wants any filter to take several values and be able to exclude them.

This task makes one filter model the only one: a field, "is" or "is not", and one or more values. It has the meaning the CLI already gives `--where key=a|b` and `--where key!=a|b`. No visible control changes here; the Filter button subtask adds the switch.

Proposed and awaiting the owner's approval: "status is not" replaces the separate Exclude status filter. A schema that still lists `exclude_status` stays valid.

Verification:
- One module, src/utils/task-filters.ts, reads and writes the filter parameters, lists the values a filter offers and matches tasks. Board, All Tasks, /api/statistics and the offline snapshot use it. Milestone aliases come from one canonicalizer in src/core/milestones.ts (the Board and All Tasks copies are gone).
- Tests: task-filters (10); web-filters-cross-view (7 links on Board, All Tasks and offline Statistics: Unassigned, no milestone, an archived milestone named by title, multi-value labels, is not, older names); server-statistics-endpoint; task-schema; rewritten board and All Tasks filter tests. Full suite: 3550 pass, 10 fail. 5 are the history_group PATCH tests (web-task-project, web-task-types) and 3 are update-nix npm/TLS tests; both groups fail before BACK-812. The other 2 were the snapshot check, fixed under BACK-812.2.
- Browser at :6421 with client-tracker: milestone=__none&milestone=m-1&assignee=__none&assignee=@user-a&not.status=Closed shows 5 on Board, All Tasks and Statistics; a direct count also gives 5. The saved selection keeps not.status. An older saved selection excludeStatus=Closed&assignee=__unassigned__&assignee=@user-a restores and shows 8 on All Tasks and Statistics.

Notes:
- Statistics sends filter parameters, not where expressions: where conditions are ANDed and cannot say "a value or empty". AC 2 was reworded.
- Links are not rewritten on load. Values are read in any case; a value a field with declared values does not have is ignored; older parameter names become the new ones on the next change.
- Text values compare ignoring case in every view (the board already did for labels). A milestone keeps its value when archived, so "no milestone" means the field is empty.
- The dock lost its exclude-status control; is not is read and kept, and BACK-812.5's panel sets it.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- SECTION:ACCEPTANCE:BEGIN -->
- [x] #1 A filter is a field, 'is' or 'is not', and one or more values: 'is' keeps tasks that have any of the values, 'is not' removes tasks that have any of them
- [x] #2 A test applies the same filter sets to the Board, All Tasks and Statistics and gets the same tasks, including 'Unassigned', 'no milestone', an archived milestone and a multi-value field
- [x] #3 All Tasks filters the tasks it already holds and no longer calls the search endpoint to filter
- [x] #4 A negated filter is recorded in the URL and in the saved selection, so it survives a reload and can be shared as a link
- [x] #5 Existing filter links and saved selections keep working, including excludeStatus, which now reads as 'status is not'
- [x] #6 A schema that lists exclude_status still validates; the entry makes status filterable and adds no second control
- [x] #7 The default schema's filter list no longer contains exclude_status, and the schema guide describes is / is not
- [x] #8 The Board, All Tasks and Statistics decide matches with the same function, built on the field registry; Statistics sends the same filter parameters and the server and the snapshot read them with the same reader (where expressions cannot say 'a value or empty')
<!-- SECTION:ACCEPTANCE:END -->
