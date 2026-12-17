---
id: BACK-811
title: Polish subtask cards, page scrolling and dropdown placement
status: Done
assignee:
  - '@claude'
created_date: '2026-12-16T22:56:00Z'
updated_date: '2026-12-17T01:29:00Z'
labels: []
dependencies: []
references:
  - src/web/components/TaskCard.tsx
  - src/web/components/TaskColumn.tsx
  - src/web/components/TaskList.tsx
  - src/web/components/SubtaskProgress.tsx
  - src/web/components/Layout.tsx
  - src/web/components/SelectControl.tsx
modified_files:
  - src/web/components/TaskCard.tsx
  - src/web/components/TaskColumn.tsx
  - src/web/components/TaskList.tsx
  - src/web/components/SubtaskProgress.tsx
  - src/web/components/Layout.tsx
  - src/web/components/SelectControl.tsx
  - src/test/web-subtask-grouping.test.tsx
  - src/test/web-select-control.test.tsx
  - src/test/web-side-navigation-loading.test.tsx
  - src/web/components/CloseIcon.tsx
  - src/web/components/TaskDetailsModal.tsx
  - src/web/components/RecordArchive.tsx
  - src/web/components/MilestonesPage.tsx
  - src/web/components/SideNavigation.tsx
  - src/web/components/SuccessToast.tsx
  - src/web/components/DocumentationDetail.tsx
  - src/web/components/Modal.tsx
  - src/web/components/DuplicateIdWarning.tsx
  - src/web/components/Navigation.tsx
type: enhancement
ordinal: 418000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner design feedback on 2026-12-17, after subtask grouping (BACK-810), the shared filter dock (BACK-807) and the shared dropdown (BACK-806) shipped:

- The parent-ID marker on subtasks shown apart from their parent repeats what the dotted subtask ID already says (T-5.3 belongs to T-5) and adds noise to the card header. It was added as BACK-810 acceptance criterion 11.
- On the board grouped by release, the page itself gains a second vertical scrollbar. It scrolls past the application into an empty page, black or white depending on the browser.
- Opening any dropdown makes the screen flicker and scroll down, and the menu can be seen moving into place.

A rounded turn on the guide line joining a nested subtask card to its parent was tried and reverted at the owner's request; the square turn stays.

Implementation plan:
1. Remove `ParentTaskMarker` and the `parentMarker` prop from the board card and the All Tasks row; keep the screen-reader text on nested groups and rows.
2. Make the main scroll area the containing block for its content, so visually hidden elements inside long content stay inside it and cannot extend the page.
3. Place a dropdown menu when it opens, before its first render, and keep focusing it from scrolling the page.
4. Update the subtask grouping tests, add tests for the page scroll and menu placement, then run tests, Biome, types and rendered QA.

Added 2026-12-17 from further owner feedback:

- The modal close X sat off-centre in some browsers because it was a text glyph, and differed from the X icon on the create form Cancel button. One shared icon component now draws every X.
- Grouped All Tasks rows all shared one background, so a subtask row read like its parent. Rows now carry a tone per nesting depth.

Verified 2026-12-17 (committed as 1dd63fc0; the task log takes no entries because this schema lists no users):

- The subtask grouping, select control and side navigation tests pass (23 tests), including the depth tones in Grouped and Flat mode.
- In the running app with the board grouped by release, the page is exactly the window height while the main area scrolls 13,506px. Opening a filter menu leaves the page and the main area at scroll 0.
- The board was checked in both lane modes, with a filter menu open, in dark and light themes.
- No text glyph X remains in the web components; ten files draw the shared CloseIcon.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- SECTION:ACCEPTANCE:BEGIN -->
- [x] #1 Board cards and All Tasks rows no longer show a parent-ID marker on subtasks, in Grouped or Flat mode
- [x] #2 With the board grouped by release, the page has no scrollbar of its own and cannot scroll past the application; only the main content area scrolls
- [x] #3 Opening a dropdown does not scroll or shift the page, and the menu first appears at its final position
- [x] #4 Automated tests cover the removed marker, the page scroll containment and the menu placement
- [x] #5 Rendered QA covers the board in both lane modes and the filter dropdowns, in light and dark themes
- [x] #6 Every close, cancel, dismiss and clear control draws the same X icon, centred in its button; no control uses a text glyph for it
- [x] #7 In Grouped All Tasks, subtask rows step one background tone per nesting level, up to two steps, in light and dark themes; Flat rows keep one tone
<!-- SECTION:ACCEPTANCE:END -->
