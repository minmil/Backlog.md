---
id: BACK-812.6
title: Fold subtasks on the board
status: Done
assignee:
  - '@claude'
created_date: '2026-12-17T01:07:00Z'
updated_date: '2026-12-17T02:41:00Z'
labels: []
dependencies: []
references:
  - prototypes/header-layout-3.html
modified_files:
  - src/web/components/SubtaskFolding.tsx
  - src/web/components/TaskList.tsx
  - src/web/components/TaskColumn.tsx
  - src/web/components/Board.tsx
  - src/test/web-board-subtask-folding.test.tsx
parent_task_id: BACK-812
type: feature
ordinal: 425000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
In Grouped mode the board shows a subtask card under its parent when both are in the same column, and always shows all of them. All Tasks can fold a parent and has a Fold all button; the board cannot, so a column with several large parents is long to scan. The owner asked for Fold all on the board and for the behaviour to be specified.

Proposed behaviour, awaiting the owner's approval:

- A card with subtask cards under it gets a fold control. Folding hides the cards nested under it in that column, at every depth.
- A subtask in another column or lane is a separate card, as today, and folding its parent does not hide it.
- The board opens unfolded, as it looks today. All Tasks keeps opening folded. The reason for the difference: a board is read for the state of every card, and a hidden card still counts in its column.
- Fold state lasts while the board stays open and is not saved, the same as All Tasks.
- A hidden card cannot be selected or moved in a batch, so a batch move never moves a card the user cannot see.
- Column counts and lane progress keep counting every task. The folded parent says how many cards it hides.

All Tasks and the board should share one folding helper.

Verification:
- One helper, SubtaskFolding (useSubtaskFolding, FoldAllButton, FoldToggle), holds the fold state, the Fold all button and the fold control for the board and All Tasks. The board keeps one fold state over the grouped rows of every column in every lane; each column renders only the cards left visible, and dropping, Alt+Up / Alt+Down and shift-click ranges work on those cards.
- The fold control sits under a parent card, on the tree line its subtasks hang from, and reads "N subtasks", where N counts every card nested under it in that column.
- Tests: new web-board-subtask-folding (7): opening unfolded and folding one group at every depth while a subtask in another column stays; Fold all and Unfold all across two lanes with lane and column counts unchanged; no fold control in Flat or without a group, and fold state kept through Flat; selection pruning and a shift-click range over visible cards; a drop next to a folded group where the indicator shows; a dragged folded parent moving alone; keyboard moves past folded groups. The folded-parent drag test fails if drops are resolved against hidden cards. Web, filter, schema, snapshot and statistics tests: 729 pass, 5 fail (the history_group tests that fail before BACK-812). Types clean; Biome at its baseline.
- Browser at :6421 with client-tracker: Fold all folds 22 groups and hides 36 cards while the columns still count 100; fold state survives opening and closing T-3 and Flat and back, and a reload opens unfolded; Release lanes fold too; folding T-3 dropped the selected T-3.2 from the selection; All Tasks still opens folded (48 rows) and Unfold all shows 100.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- SECTION:ACCEPTANCE:BEGIN -->
- [x] #1 In Grouped mode a card with subtask cards under it has a fold control with the accessible name 'Hide N subtasks of ID' or 'Show N subtasks of ID' and the matching expanded state, where N is the number of cards it hides
- [x] #2 Folding a card hides every card nested under it in that column, at every depth; subtasks shown as separate cards in other columns or lanes stay visible
- [x] #3 The board opens with every group unfolded; fold state survives opening and closing a task and switching to Flat and back, and is not kept across a reload
- [x] #4 The view row's Fold all folds every group on the board, across columns and lanes; while any group is folded the button reads Unfold all and unfolds every group
- [x] #5 Fold all / Unfold all shows only in Grouped mode and only when at least one card has subtasks under it; Flat mode shows no fold control on any card
- [x] #6 A folded card shows how many cards it hides; the column count and the lane progress still count every task
- [x] #7 Folding a group removes its hidden cards from the selection, and a shift-click range selects visible cards only
- [x] #8 Dragging and Alt+Up / Alt+Down reorder cards correctly around folded groups: the dragged card lands where the indicator shows, the saved order of hidden cards does not change, and dragging a folded parent moves only the parent, as today
- [x] #9 All Tasks and the board use the same folding helper, and All Tasks behaves as before
- [x] #10 Automated tests cover folding one group, Fold all across columns, the selection rule, and drag and keyboard reordering next to a folded group
<!-- SECTION:ACCEPTANCE:END -->
