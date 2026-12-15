---
id: BACK-810
title: Group subtasks under their parents on the board and in All Tasks
status: Done
assignee:
  - '@claude'
created_date: '2026-12-15T05:15:00Z'
updated_date: '2026-12-15T06:31:00Z'
labels: []
dependencies: []
references:
  - src/web/components/TaskList.tsx
  - src/web/components/Board.tsx
  - src/web/components/TaskColumn.tsx
modified_files:
  - src/web/lib/task-hierarchy.ts
  - src/web/lib/task-hierarchy.test.ts
  - src/web/hooks/useSubtaskLayout.ts
  - src/web/components/SubtaskLayoutControl.tsx
  - src/web/components/SubtaskProgress.tsx
  - src/web/components/TaskCard.tsx
  - src/web/components/TaskList.tsx
  - src/web/components/TaskColumn.tsx
  - src/web/components/Board.tsx
  - src/test/web-subtask-grouping.test.tsx
type: enhancement
ordinal: 417000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Teams that split work into subtasks (for example one subtask per release step, or investigation subtasks) end up with several cards and rows that look alike. In All Tasks, sorting by any column other than ID scatters a parent and its subtasks; on the board, a parent and its subtasks in the same column sit apart in whatever order cards were dragged. Readers cannot tell at a glance which items belong together.

The grouping must stay generic: it relies only on the parent-subtask relationship and the configured statuses, never on what the subtasks represent, how many there are, or project-specific fields. Grouping is a display choice; it does not change saved task data or CLI behavior.

Upstream BACK-222 covers parent and subtask presentation more broadly but excludes changes to ordering and dragging. This fork task deliberately changes drag behavior in grouped mode.

Implementation plan:
1. Add `src/web/lib/task-hierarchy.ts`: build display rows (task, depth, display parent, context flag) from an ordered or comparator-sorted list, hide folded descendants, count subtask progress with the configured final status, and place a moved card in the flat column order between its grouped neighbours. Unit tests cover order, sorting, filtered ancestors, cycles, folding and placement.
2. Keep the Grouped / Flat choice in one browser preference read by both views (default Grouped).
3. All Tasks: in Grouped mode render hierarchy rows with indentation, a fold button per parent (folded by default; filtered ancestors open), fold/unfold all, and a marked parent row outside the filter. Flat keeps the current list and shows the parent ID on subtasks.
4. Board: each lane/status cell renders hierarchy rows; nested cards indent once with a guide line. Drops and Alt+Up/Down moves resolve to a slot among siblings and send one reorder request that keeps the flat ordinal order monotonic, so only the moved card is saved. Cross-column drops move only the dragged card. Cards shown apart from their parent show its ID.
5. Share the subtask progress chip between card and table; run tests, Biome, types, build, and rendered QA.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- SECTION:ACCEPTANCE:BEGIN -->
- [x] #1 All Tasks and the board share one Grouped / Flat display switch; Grouped is the default, and Flat shows today's ungrouped behavior
- [x] #2 Switching between Grouped and Flat never changes task files, saved card order, or CLI output
- [x] #3 In Grouped All Tasks, each subtask row sits directly under its parent, indented one step per level, for any nesting depth
- [x] #4 In Grouped All Tasks, parents open folded; each parent row folds or unfolds its subtasks, and the toolbar can fold or unfold all of them
- [x] #5 A folded parent row shows how many of its subtasks are in the final status, using the configured statuses only
- [x] #6 Sorting a column in Grouped All Tasks orders top-level tasks by that column and orders subtasks by it within their parent, without splitting a group
- [x] #7 When a filter matches a subtask but not its parent, Grouped All Tasks still shows the parent, visibly marked as outside the filter, so the subtask keeps its context
- [x] #8 On the Grouped board, a subtask in the same column and lane as its parent appears directly under the parent as a narrower, indented card joined by a guide line; deeper levels do not indent further
- [x] #9 On the Grouped board, dragging a parent within its column moves its grouped subtasks with it, and dragging a subtask within the column reorders it only among its grouped siblings
- [x] #10 On the Grouped board, dragging any card to another column or lane changes only that card
- [x] #11 A subtask shown apart from its parent (different column, lane, or Flat mode) shows its parent ID
- [x] #12 Grouping, folding, and dragging are keyboard accessible and announced to assistive technology
- [x] #13 Automated tests cover grouped order, sorting within groups, filtered ancestors, folding, nested levels, and grouped drag behavior
- [x] #14 Rendered QA covers the board and All Tasks in both modes, light and dark themes, on desktop and a narrow width
<!-- SECTION:ACCEPTANCE:END -->
