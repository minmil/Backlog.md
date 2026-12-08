---
id: BACK-806
title: Share one searchable dropdown across the web UI
status: Done
assignee:
  - '@claude'
created_date: '2026-12-08T01:26:00Z'
updated_date: '2026-12-08T01:27:00Z'
labels: []
dependencies: []
references:
  - src/web/components/SelectControl.tsx
  - src/web/components/schema/MilestonePicker.tsx
type: enhancement
ordinal: 413000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Milestone selects were hard to use once a project had many similar releases (e.g. several UAT and delivery releases that differ only by date): one long unsorted list with no search. Other long dropdowns (categories, owners) had the same problem, the update author menu had poor contrast, and Escape on an open menu inside the task modal closed the whole modal. The board release filter also listed no releases because it never received the milestone list.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- SECTION:ACCEPTANCE:BEGIN -->
- [x] #1 Every single-choice dropdown uses one shared component with keyboard navigation (arrows, Enter, Escape, Tab)
- [x] #2 Dropdowns with more than 8 options show a search box that matches every typed word; shorter ones do not
- [x] #3 All milestone selects (task form, All Tasks, board and statistics filters, release reassign) use a picker grouped into upcoming, past and no date with search by name or date and open-task counts
- [x] #4 The label and status multi-select filters get the same search box above 8 options
- [x] #5 Escape on an open menu inside the task modal closes only the menu, and the update author menu has readable contrast
- [x] #6 The board release filter lists releases and filters tasks
<!-- SECTION:ACCEPTANCE:END -->
