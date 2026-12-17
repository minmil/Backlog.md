---
id: BACK-812.2
title: Give the Board and All Tasks one fixed row for the count and the view switches
status: Done
assignee:
  - '@claude'
created_date: '2026-12-17T01:06:00Z'
updated_date: '2026-12-17T02:04:00Z'
labels: []
dependencies: []
references:
  - prototypes/header-layout-3.html
modified_files:
  - src/web/components/ViewRow.tsx
  - src/web/components/Board.tsx
  - src/web/components/TaskList.tsx
  - src/test/web-board-filters.test.tsx
  - src/test/web-view-row.test.tsx
  - scripts/verify-html-snapshot.mjs
parent_task_id: BACK-812
type: enhancement
ordinal: 421000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
On the Board, the lane switch, Grouped / Flat and the filter dock share one wrapping toolbar. On All Tasks the count, Grouped / Flat, Fold all, Clean Up and New Task share the title row. A control that appears or disappears pushes its neighbours, and the same control is in a different place on each page.

This task gives both pages the same first row. Its left side is the result count. Its right side is a group with a fixed order whose last control, Grouped / Flat, is flush right. Controls that come and go are at the left end of that group, so nothing to their right moves.

The filter dock stays below this row until the Filter button subtask replaces it with pills. Fold all on the board arrives with the board folding subtask; this task leaves its place ready.

Verified 2026-12-17: new view row tests check the order on both pages, Fold all gone in Flat and the selection bar below the row. In the running app Grouped / Flat sat at the same position (right edge 1746px, top 96px at 1772px width) on the Board and on All Tasks, folded, unfolded and in Flat, and the count stayed at 336px. At 1440px width both rows are one 30px line. The row starts 24px below the top bar; the filter dock still follows it until BACK-812.5.

Follow-up: the HTML snapshot check waited for "Showing N of N tasks" to know All Tasks had opened; the board now shows the same count, so the check waits for the All Tasks row (aria-label "Task list view controls"). html-snapshot.test.ts: 5 pass.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- SECTION:ACCEPTANCE:BEGIN -->
- [x] #1 The Board and All Tasks both start with one row: 'Showing N of M tasks' on the left; on the right, in this order, Clean Up, Fold all / Unfold all, the All tasks / milestone switch (Board only) and Grouped / Flat flush right
- [x] #2 The Board shows the count, where N is the number of cards matching the filters
- [x] #3 Grouped / Flat is at the same horizontal position on both pages and does not move when Fold all or Clean Up appears or disappears, when the count changes width, or when filters change
- [x] #4 Fold all / Unfold all is absent in Flat mode, not disabled
- [x] #5 The board's selection bar appears on its own full-width line below the row
- [x] #6 At 1440px width the row keeps to one line and its controls do not wrap
- [x] #7 Automated tests cover the order of the row on both pages and the absence of Fold all in Flat mode
<!-- SECTION:ACCEPTANCE:END -->
