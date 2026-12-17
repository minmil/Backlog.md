---
id: BACK-812.5
title: Replace the filter dock with a Filter button and filter pills
status: Done
assignee:
  - '@claude'
created_date: '2026-12-17T01:07:00Z'
updated_date: '2026-12-17T11:49:00Z'
labels: []
dependencies: []
references:
  - prototypes/header-layout-3.html
modified_files:
  - src/web/components/SelectControl.tsx
  - src/test/web-board-batch-move.test.tsx
  - src/test/web-board-filters.test.tsx
  - src/test/web-filters-cross-view.test.tsx
  - src/test/web-language-display.test.tsx
  - src/test/web-milestone-columns-pills.test.tsx
  - src/test/web-milestone-picker.test.tsx
  - src/test/web-schema-field-filter.test.tsx
  - src/test/web-select-control.test.tsx
  - src/test/web-shared-filter-navigation.test.tsx
  - src/test/web-statistics-filters.test.tsx
  - src/test/web-subtask-grouping.test.tsx
  - src/test/web-task-acceptance-progress.test.tsx
  - src/test/web-task-detail-deeplink.test.tsx
  - src/test/web-task-list-labels-menu.test.tsx
  - src/test/web-task-list-table-width.test.tsx
  - src/test/web-task-project.test.tsx
  - src/test/web-view-row.test.tsx
  - src/utils/task-filters.ts
  - src/web/App.tsx
  - src/web/components/Board.tsx
  - src/web/components/BoardPage.tsx
  - src/web/components/LabelFilterDropdown.tsx
  - src/web/components/Layout.tsx
  - src/web/components/Navigation.tsx
  - src/web/components/Statistics.tsx
  - src/web/components/TaskList.tsx
  - src/web/components/ViewRow.tsx
  - src/web/components/schema/FieldFilter.tsx
  - src/web/components/schema/TaskFilterDock.tsx
  - src/web/hooks/useTaskFilters.ts
  - src/test/filter-controls-driver.tsx
  - src/test/web-task-filter-controls.test.tsx
  - src/web/components/TaskFilterControls.tsx
  - scripts/verify-html-snapshot.mjs
parent_task_id: BACK-812
type: enhancement
ordinal: 424000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The filter dock is a bordered panel that shows every configured filter as its own dropdown, whether or not it is in use. It takes 162px of height on the Board and the owner finds it too prominent.

The agreed mock shows only the filters in use. A Filter button in the top bar opens one panel: the view's fields on the left, the values of the chosen field on the right. Each filter in use is a pill below the view row; pills get the full width of the page and wrap onto further lines, pushing the content down. The Reset filters link sits next to the result count.

This task replaces the dock, the per-field filter control and the label dropdown with that single implementation. It relies on the shared filter model for is / is not and on the per-view lists for which fields a view offers.

Verification:
- One component file, TaskFilterControls, holds the Filter button (placed in the top bar through a slot Layout provides), the panel, the one value list and the pills; ViewRow shows the count, Reset filters and the pills. The dock, FieldFilter and LabelFilterDropdown are deleted.
- Tests: new web-task-filter-controls (9: several values, negating, is not before any value, removing by pill, Reset, Overdue, Unassigned and empty milestone first, search above eight values, absent without filters, keyboard, accessible names). The board, All Tasks, Statistics, cross-view and navigation tests now drive the panel and pills. The HTML snapshot check filters All Tasks inside the exported file (is, is not, Reset). Web, filter, schema, snapshot and statistics tests: 533 pass, 5 fail (the history_group tests that fail before BACK-812). Types clean; Biome at its baseline.
- Browser at :6421 with client-tracker: EN/JA stays at x=1182 on Board, All Tasks, Statistics and Releases; the Filter button shows only on Board and All Tasks (the tracker gives Statistics no list). one Client value + Client facing Yes + No release shows 7 of 100, matching a count from /api/tasks. Arrow keys, Space, Enter and Escape behave as specified; Space and Enter tick once.

Notes:
- Statistics keeps its figures on screen while a filter change refetches them, so the panel stays open; the full spinner shows only on the first load.
- Yes/no fields offer Yes and No; people show by name and milestones by title.
- All Tasks no longer takes availableMilestones; it was only used by the dock.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- SECTION:ACCEPTANCE:BEGIN -->
- [x] #1 On the Board, All Tasks and Statistics the top bar shows a Filter button at the left end of its right-hand group, followed by a thin vertical separator; on other pages, and on a view with no filters configured, the button is absent and the controls to its right keep their position
- [x] #2 The button shows the number of filters in use in a soft-tinted badge, and no badge at zero
- [x] #3 The button opens a panel listing the view's filter fields on the left and, for the chosen field, its values as checkboxes on the right with an 'is / is not' switch and Clear; a change applies at once and the panel stays open
- [x] #4 Value lists offer the field's declared values, or the values found on the tasks when none are declared; assignee keeps 'Unassigned' and milestone keeps its 'no milestone' choice; a list of more than eight values has a search box
- [x] #5 Overdue is one entry in the field list that turns on and off without a value list
- [x] #6 Each filter in use is a pill on full-width lines below the view row, reading the field, 'not' when negated, and its values, or 'N selected' beyond two; pills wrap onto further lines and push the content down
- [x] #7 Clicking a pill opens that field's value list at the pill; the pill's close button removes the filter
- [x] #8 A 'Reset filters' link appears next to the count only while a filter is in use; Statistics shows the link and the pills without a count
- [x] #9 The panel and the value lists work by keyboard: arrow keys move, Space toggles, Escape closes and returns focus to what opened them; controls have accessible names and the is / is not switch announces its state
- [x] #10 The filter dock, the per-field filter control and the label dropdown are removed; one value-list component serves the panel and the pills
- [x] #11 Filtering works the same in an exported snapshot
- [x] #12 Automated tests cover choosing several values, negating, removing by pill, Reset, carrying a selection between views, and keyboard use
<!-- SECTION:ACCEPTANCE:END -->
