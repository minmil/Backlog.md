---
id: BACK-812.2
title: Give the Board and All Tasks one fixed row for the count and the view switches
status: To Do
assignee: []
created_date: '2026-12-17T01:06:00Z'
labels: []
dependencies: []
references:
  - prototypes/header-layout-3.html
parent_task_id: BACK-812
type: enhancement
ordinal: 421000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
On the Board, the lane switch, Grouped / Flat and the filter dock share one wrapping toolbar. On All Tasks the count, Grouped / Flat, Fold all, Clean Up and New Task share the title row. A control that appears or disappears pushes its neighbours, and the same control is in a different place on each page.

This task gives both pages the same first row. Its left side is the result count. Its right side is a group with a fixed order whose last control, Grouped / Flat, is flush right. Controls that come and go are at the left end of that group, so nothing to their right moves.

The filter dock stays below this row until the Filter button subtask replaces it with pills. Fold all on the board arrives with the board folding subtask; this task leaves its place ready.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- SECTION:ACCEPTANCE:BEGIN -->
- [ ] #1 The Board and All Tasks both start with one row: 'Showing N of M tasks' on the left; on the right, in this order, Clean Up, Fold all / Unfold all, the All tasks / milestone switch (Board only) and Grouped / Flat flush right
- [ ] #2 The Board shows the count, where N is the number of cards matching the filters
- [ ] #3 Grouped / Flat is at the same horizontal position on both pages and does not move when Fold all or Clean Up appears or disappears, when the count changes width, or when filters change
- [ ] #4 Fold all / Unfold all is absent in Flat mode, not disabled
- [ ] #5 The board's selection bar appears on its own full-width line below the row
- [ ] #6 At 1440px width the row keeps to one line and its controls do not wrap
- [ ] #7 Automated tests cover the order of the row on both pages and the absence of Fold all in Flat mode
<!-- SECTION:ACCEPTANCE:END -->
