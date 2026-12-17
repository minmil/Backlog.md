---
id: BACK-812.6
title: Fold subtasks on the board
status: To Do
assignee: []
created_date: '2026-12-17T01:07:00Z'
labels: []
dependencies: []
references:
  - prototypes/header-layout-3.html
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
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- SECTION:ACCEPTANCE:BEGIN -->
- [ ] #1 In Grouped mode a card with subtask cards under it has a fold control with the accessible name 'Hide N subtasks of ID' or 'Show N subtasks of ID' and the matching expanded state, where N is the number of cards it hides
- [ ] #2 Folding a card hides every card nested under it in that column, at every depth; subtasks shown as separate cards in other columns or lanes stay visible
- [ ] #3 The board opens with every group unfolded; fold state survives opening and closing a task and switching to Flat and back, and is not kept across a reload
- [ ] #4 The view row's Fold all folds every group on the board, across columns and lanes; while any group is folded the button reads Unfold all and unfolds every group
- [ ] #5 Fold all / Unfold all shows only in Grouped mode and only when at least one card has subtasks under it; Flat mode shows no fold control on any card
- [ ] #6 A folded card shows how many cards it hides; the column count and the lane progress still count every task
- [ ] #7 Folding a group removes its hidden cards from the selection, and a shift-click range selects visible cards only
- [ ] #8 Dragging and Alt+Up / Alt+Down reorder cards correctly around folded groups: the dragged card lands where the indicator shows, the saved order of hidden cards does not change, and dragging a folded parent moves only the parent, as today
- [ ] #9 All Tasks and the board use the same folding helper, and All Tasks behaves as before
- [ ] #10 Automated tests cover folding one group, Fold all across columns, the selection rule, and drag and keyboard reordering next to a folded group
<!-- SECTION:ACCEPTANCE:END -->
