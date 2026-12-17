---
id: BACK-812.1
title: >-
  Move the page title, the create menu and the app links into the top bar and
  sidebar foot
status: Done
assignee:
  - '@claude'
created_date: '2026-12-17T01:06:00Z'
updated_date: '2026-12-17T01:36:00Z'
labels: []
dependencies: []
references:
  - prototypes/header-layout-3.html
modified_files:
  - src/web/components/Navigation.tsx
  - src/web/components/Layout.tsx
  - src/web/App.tsx
  - src/web/components/ThemeToggle.tsx
  - src/web/components/SideNavigation.tsx
  - src/web/components/Board.tsx
  - src/web/components/BoardPage.tsx
  - src/web/components/TaskList.tsx
  - src/web/components/MilestonesPage.tsx
  - src/web/components/DraftsList.tsx
  - src/web/components/Statistics.tsx
  - src/web/components/Settings.tsx
  - src/test/web-side-navigation-loading.test.tsx
  - src/test/web-milestones-page-search.test.tsx
  - src/test/web-draft-editing.test.tsx
  - src/test/web-task-list-table-width.test.tsx
  - src/test/web-board-drag-hidden-columns.test.tsx
  - src/test/web-board-batch-move.test.tsx
  - src/test/web-milestone-columns-pills.test.tsx
  - src/test/web-task-list-labels-menu.test.tsx
  - src/test/web-language-display.test.tsx
  - src/test/web-task-project.test.tsx
  - src/test/web-board-filters.test.tsx
  - src/test/web-subtask-grouping.test.tsx
  - src/test/web-task-acceptance-progress.test.tsx
  - src/test/web-top-bar.test.tsx
parent_task_id: BACK-812
type: enhancement
ordinal: 420000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The top bar holds only the project name and "powered by Backlog.md". Every page then spends a row on its own title and create button, and on narrower windows the button wraps below the title. Export HTML and the theme switch sit beside the language toggle although they are rarely used.

This task gives the top bar and the sidebar foot their final shape, as in the agreed mock. The Filter button joins the top bar in a later subtask.

Decisions already taken with the owner:

- The language toggle stays in the top bar: it is flipped during meetings.
- The view switches do not go in the top bar.
- The sidebar foot has Settings and the theme switch on the first line, Export HTML and the version on the second.

Proposed and awaiting the owner's approval:

- The split button always reads "+ New task", on every page, so the top bar never changes shape. Draft, the milestone term and Document are in its menu. A decision is not offered: creating decisions is hidden in the app today.
- In an exported snapshot, Save and Save As stay in the top bar, because saving is the main action there.
- "powered by Backlog.md" leaves the top bar. The sidebar version line still names Backlog.md.

Verified 2026-12-17: the new top bar tests cover the title on every route, each create entry (the Release entry opens the add dialog on the Releases page and clears its request), the snapshot top bar and both sidebar foot layouts. In the running app the top bar reads "Client Tracker / Kanban Board", the create menu offers Draft, Release and Document, and the Release entry opened the add dialog. The page headings and create buttons are gone from Board, All Tasks, Releases, Drafts, Statistics and Settings.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- SECTION:ACCEPTANCE:BEGIN -->
- [x] #1 On every route the top bar shows the project name followed by the page title, using the sidebar's names (Kanban Board, All Tasks, the milestone term in the plural, Drafts, Statistics, Settings, Documentation, Decisions)
- [x] #2 Board, All Tasks, Releases, Drafts, Statistics and Settings no longer render their own page heading, and Statistics loses its subtitle; a document or decision page keeps the record's title as its heading
- [x] #3 The right side of the top bar holds the language toggle and a '+ New task' split button whose menu offers Draft, the milestone term and Document; these controls are at the same position on every page
- [x] #4 Each menu entry opens the create flow its page button opened before, from any page: the task and draft forms, the add-milestone dialog on the Releases page, and the new-document page
- [x] #5 The '+ New Task', '+ New Draft' and '+ Add release' page buttons are removed
- [x] #6 The expanded sidebar foot shows Settings and the theme switch on one line, then Export HTML with an icon and the version right-aligned on the next; the version is no longer part of the Settings link
- [x] #7 The collapsed sidebar shows Settings, the theme switch and Export HTML as icons with tooltips
- [x] #8 In an exported snapshot the top bar shows Save and Save As and no Export HTML link appears anywhere
- [x] #9 The top bar no longer shows 'powered by Backlog.md'
- [x] #10 Automated tests cover the page title per route, each create entry, and the sidebar foot expanded, collapsed and in a snapshot
<!-- SECTION:ACCEPTANCE:END -->
