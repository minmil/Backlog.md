---
id: BACK-816
title: Add an All / Due soon / Overdue switch beside the Filter button
status: Done
assignee:
  - '@claude'
created_date: '2026-12-17T05:22:00Z'
updated_date: '2026-12-17T05:36:00Z'
labels: []
dependencies:
  - BACK-815
modified_files:
  - src/guidelines/task-schema.md
  - src/schema/field-registry.ts
  - src/test/filter-controls-driver.tsx
  - src/test/task-filters.test.ts
  - src/test/web-board-batch-move.test.tsx
  - src/test/web-task-filter-controls.test.tsx
  - src/utils/task-filters.ts
  - src/web/components/TaskFilterControls.tsx
  - src/web/components/ViewRow.tsx
  - src/web/hooks/useTaskFilters.ts
type: enhancement
ordinal: 427000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner request on 2026-12-17: finding overdue work should take one click, not opening the Filter panel and ticking Overdue, and there should be a middle choice for overdue plus work close to its deadline. The owner asked the agent to choose the place and the control.

Choice: a three-way segmented control, All / Due soon / Overdue, in the top bar just left of the Filter button. It sits with the other filtering, shows on every view that filters tasks (Board, All Tasks, Statistics), and does not move the Filter button, the language toggle or + New task.

Context a future agent needs:

- Overdue comes from a date field's `overdue_when` rule (`FieldRegistry.isOverdue`): the date is before today and the rule's condition, usually a list of open statuses, matches. A task is overdue when any such field is.
- There is no due-soon rule today. Due soon means overdue, or due within the next 7 days under the same rule. The window is fixed; it can become a schema setting if an owner needs another one.
- The switch replaces the Overdue entry of the filter panel (the `overdue` key, written as `overdue=1`). Old links must still open on Overdue.
- Like the other filters, the choice lives in the URL, carries between views, and is cleared by Reset filters. The switch shows it, so it gets no pill and is not counted on the Filter button.
- Projects without a date field that has an overdue rule show no switch. The default schema's Due date has no rule.

Outcome (2026-12-17):

- The switch is a segmented control rendered with the Filter button into the top bar's filter slot. Due soon has a tooltip saying it includes overdue tasks.
- The choice is a filter with key due and one value, soon or overdue, so the server, the exported snapshot, Reset filters and the shared URL handling all treat it like the other filters. An overdue=1 link reads as due=overdue. A field named due or overdue is filtered under field.<key>.
- Overdue is due within -1 days: the registry has one date check, isDueWithin, under each date field's overdue rule. A task counts when any such field matches.
- An overdue entry in a filters list is still accepted and adds nothing; the guide says so.
- Checked on the owner's tracker at 1440px: the switch sits left of Filter on Board, All Tasks and Statistics. Filter, EN and + New task kept their x position across the three pages and the three choices. Board, All Tasks and Statistics agree: 58 overdue and 62 due soon out of 100. Due soon carried from Board to All Tasks to Statistics, an overdue=1 link opened on Overdue, and Reset returned the switch to All.
- Not done: cards do not mark tasks due soon, only overdue ones.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- SECTION:ACCEPTANCE:BEGIN -->
- [x] #1 When a date field has an overdue rule, Board, All Tasks and Statistics show All / Due soon / Overdue just left of the Filter button; otherwise the switch is absent
- [x] #2 Overdue shows the tasks past a date whose overdue rule applies; Due soon shows those and the ones due within the next 7 days under the same rule
- [x] #3 The choice is kept in the URL and carried between views like the other filters, and a link with the older overdue=1 opens on Overdue
- [x] #4 Reset filters returns the switch to All; the choice has no pill and is not counted on the Filter button
- [x] #5 The filter panel no longer offers Overdue
- [x] #6 The Filter button, the language toggle and + New task keep their position
<!-- SECTION:ACCEPTANCE:END -->
