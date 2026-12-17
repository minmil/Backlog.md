---
id: BACK-812
title: >-
  Redesign the page header: title in the top bar, one fixed view row, filter
  pills
status: Done
assignee:
  - '@claude'
created_date: '2026-12-17T01:06:00Z'
updated_date: '2026-12-17T04:56:00Z'
labels: []
dependencies: []
references:
  - prototypes/header-layout-3.html
type: enhancement
ordinal: 419000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner design feedback on 2026-12-17, after the shared filter dock (BACK-807) and subtask grouping (BACK-810) shipped:

- The bordered filter dock is too prominent. The owner prefers quiet filters and wants Reset next to the result count.
- Switching All tasks / Release or Grouped / Flat, and the Fold all button coming and going, makes the other controls change position.
- From the top bar to the first card is 310px on the Board and 267px on All Tasks at 1440px width. The top bar holds only the project name, and each page spends a row on its title and its create button, which sometimes wraps below the title.
- A status filter is not useful on the board but is in All Tasks, so each view needs its own filter list.
- A filter should take several values with checkboxes and be able to exclude them.

Three rounds of throwaway mocks settled the layout. The agreed one is prototypes/header-layout-3.html, variant "Proposed":

- Top bar: project name / page title on the left. On the right a Filter button, a thin separator, the language toggle and a "+ New task" split button.
- Sidebar foot: Settings and the theme switch on the first line, Export HTML and the version on the second.
- Page: one fixed row with "Showing N of M tasks" and Reset filters on the left and Fold all, All tasks / Release and Grouped / Flat on the right. Active filters are pills on full-width lines below it.
- Fold all on the board is new behaviour.

In the mock the content starts 72px below the top bar with no filter, 116px with one line of pills and 156px with two.

The work is split into six subtasks, to be done in this order because each builds on the one before:

1. Top bar and sidebar foot.
2. Fixed view row on the Board and All Tasks.
3. One filter model with is / is not.
4. A filter list per view.
5. Filter button and pills, replacing the dock.
6. Subtask folding on the board.

The mocks are throwaway and stay out of main.

Implementation plan (written 2026-12-17, awaiting the owner's approval; nothing is implemented yet):

Before starting: BACK-811 is committed on tasks/design-adjustments but its task is still In Progress with unchecked criteria, and it touches the same files; finalize it first. Do this work on its own branch with one commit per subtask, each leaving the app working. Capture prototypes/ on a throwaway branch.

1. BACK-812.1, top bar and sidebar foot.
   - `Navigation.tsx`: derive the page title from the first path segment with a small map that reuses the sidebar names and `milestoneTerminology`; remove "powered by"; the right group becomes the language toggle and a split button; Save / Save As stay for snapshots.
   - Create menu: `App.tsx` already owns `handleNewTask` and `handleNewDraft`, which open the global task form; pass them through `Layout`. The milestone entry navigates to the Releases page with router state that `MilestonesPage` reads to open its existing add dialog. The document entry navigates to `/documentation/new`.
   - Remove the page headings and create buttons from `Board.tsx`, `TaskList.tsx`, `MilestonesPage.tsx`, `DraftsList.tsx`, `Statistics.tsx` and `Settings.tsx`, and the `onNewTask` / `onNewDraft` props that fed them.
   - `SideNavigation.tsx` foot: two lines when expanded, three icons when collapsed; the theme toggle and the export link move here.
   - Tests to rewrite: the board header helper in `web-board-filters`, `web-milestones-page-search`, `web-side-navigation-loading`, `web-language-display`.

2. BACK-812.2, fixed view row.
   - One small row component with a left and a right slot, used by `Board.tsx` and `TaskList.tsx`. The right group does not shrink or wrap and has a fixed order, with the conditional controls first.
   - Trim the page top padding to the mock's roomy spacing.

3. BACK-812.3, one filter model.
   - One module reads the URL parameters into the registry's `FieldCondition` list, writes them back, and exposes one match function over `registry.matches`. Values are canonicalised against the offered choices, as the dock does today.
   - Negation is written as a `not.<field>` parameter, which cannot collide with a field key. `excludeStatus` and `excludeStatuses` are read as `not.status`.
   - Replace the Board's `filteredTasks` loop and the unused older filter props, the canonicalisation effects in `BoardPage.tsx`, and in `TaskList.tsx` both the search call and the custom-field matching. `Statistics.tsx` builds its `where` list from the same conditions.
   - Before removing the search call, confirm the page already holds every task the search returns.
   - Schema: accept `exclude_status` as another name for `status` in a filter list; update the default schema and the guide.

4. BACK-812.4, per-view lists.
   - `validateUi` in `src/schema/index.ts`: drop the "not both" error and the merge; validate each list under its own path. One helper returns the list for a view.
   - `useSharedFilterParams` keeps saving every filter parameter; each view reads and resets only its own.
   - Update `src/guidelines/task-schema.md` and `docs/examples/operations-tracker-schema.yml`.

5. BACK-812.5, Filter button and pills.
   - A Filter button in `Navigation.tsx`, shown by route; a pill line in the view row; one value-list component for both, built on the anchoring, search box and keyboard handling already in `SelectControl.tsx`.
   - `Layout` already holds the tasks; pass the milestones and labels the value lists need.
   - Delete `TaskFilterDock.tsx`, `FieldFilter.tsx` and `LabelFilterDropdown.tsx`; rewrite the filter tests against the new controls.

6. BACK-812.6, board folding.
   - Move the fold state in `TaskList.tsx` into one shared hook with a default per page. `Board.tsx` owns the board's state and passes it to `TaskColumn.tsx`, which renders `visibleHierarchyRows`.
   - `TaskColumn.tsx` uses the visible rows for the drop index, the drop indicator, shift-range selection and focus after a keyboard move. `Board.tsx` drops hidden cards from the selection.
   - The fold control goes on `TaskCard.tsx` beside the subtask progress.

For every subtask: run `groma agent-instructions` before changing files, run the tests, Biome and the type check, check the rendered result against a real tracker at 1440px, look for a simpler shape once it works, and record the modified files on the task.

Not covered by this plan: narrow and mobile widths beyond not breaking, showing the tagged version when running from source, and the Releases and Drafts page bodies.

Outcome (2026-12-17):

- All six subtasks are done and committed on tasks/back-812-page-header. The mocks are on the throwaway branch prototype/back-812-header-layout.
- The owner approved rewording the spacing criterion. As first written it measured the first card and the first table row, which sit below the column heading and the table header, as in the mock. At 1440px with no filter, the Board columns start 74px and the All Tasks table 75px below the top bar (mock: 72px).
- Checked across ten states at 1440px: Grouped / Flat, the count, Filter, the language toggle and + New task keep their position on both pages.
- Statistics with a filter list is covered only by a unit test. The tracker's Statistics has no list, so it shows no Filter button.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- SECTION:ACCEPTANCE:BEGIN -->
- [x] #1 All six subtasks are done
- [x] #2 Grouped / Flat, the count and the top bar controls keep their position when the page, the layout, the lane mode or the filters change
- [x] #3 The mock files are captured on a throwaway branch and are not part of the merged change
- [x] #4 At 1440px width with no filter active, the Board columns and the All Tasks table start at most 80px below the top bar
<!-- SECTION:ACCEPTANCE:END -->
