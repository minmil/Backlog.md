---
id: BACK-812.4
title: Let each view list its own filters
status: To Do
assignee: []
created_date: '2026-12-17T01:06:00Z'
labels: []
dependencies: []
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
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- SECTION:ACCEPTANCE:BEGIN -->
- [ ] #1 ui.task_filters is the filter list of every view without its own list; ui.board.filters, ui.task_list.filters and ui.statistics.filters each replace it for that view; a schema may use both forms together
- [ ] #2 A schema with only per-view lists gives each view its own list, no longer the merged one; a view with no list at all offers no filters
- [ ] #3 A view applies and shows only the filters it lists; a selection on a field the view does not list is ignored there and kept for the views that list it
- [ ] #4 Reset filters clears the filters of the current view only
- [ ] #5 backlog schema validate reports unknown, hidden and unfilterable fields under the list they are in, and accepts overdue in a per-view list
- [ ] #6 The schema guide and its examples describe the shared list and the per-view lists, and no longer tell the reader to move per-view lists into task_filters
- [ ] #7 Automated tests cover a schema where the board omits status and All Tasks lists it: the board neither offers nor applies a status selection made in All Tasks
<!-- SECTION:ACCEPTANCE:END -->
