---
id: BACK-819
title: Centre the board's subtask fold toggle between the cards
status: Done
assignee:
  - '@claude'
created_date: '2026-12-17T11:05:00Z'
updated_date: '2026-12-17T11:06:00Z'
labels: []
dependencies:
  - BACK-818
modified_files:
  - src/web/components/TaskColumn.tsx
type: enhancement
ordinal: 430000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
On the board, a parent card's fold toggle ("1 subtask") sat 4px under the parent card and 12px above the next card, so it read as stuck to the parent. It now sits in the middle of the gap.

Outcome: the toggle's top margin is now 12px (mt-3). The card's 8px bottom margin collapses into it, so the toggle sits 12px under the parent card and 12px above the next card, folded or unfolded, as measured in the browser.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- SECTION:ACCEPTANCE:BEGIN -->
- [x] #1 On the board the fold toggle has the same space above, to the parent card, as below, to the next card, folded and unfolded
<!-- SECTION:ACCEPTANCE:END -->
