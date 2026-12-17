---
id: BACK-813
title: Order releases by due date and reveal past releases on demand
status: In Progress
assignee:
  - '@claude'
created_date: '2026-12-17T01:08:00Z'
updated_date: '2026-12-17T13:45:00Z'
labels: []
dependencies: []
modified_files:
  - src/file-system/operations.ts
  - src/web/components/ReleaseTimeline.tsx
  - src/web/components/MilestonesPage.tsx
  - src/web/components/Board.tsx
  - CLI-INSTRUCTIONS.md
  - src/test/due-date.test.ts
  - src/test/web-release-timeline.test.tsx
  - src/test/web-milestones-page-search.test.tsx
  - src/test/web-milestones-page-unassigned-filter.test.tsx
  - src/test/web-milestone-columns-pills.test.tsx
  - src/test/web-task-detail-deeplink.test.tsx
type: enhancement
ordinal: 426000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner feedback on 2026-12-17. The Releases page lists releases by milestone ID, so releases whose names share a prefix (for example separate UAT and delivery trains) stack together instead of following the calendar. A release only leaves the upcoming list once every task in it is done, so a release that went out last week stays among the upcoming ones, and finished releases sink to a collapsed list at the bottom, so the page does not read in time order. The unassigned task list opens expanded and pushes the releases down. Kanban release lanes and `backlog milestone list` use the same ID order, and the board shows every past release lane.

Owner decisions on 2026-12-17: the board grouped by release follows the same order and the same past-release reveal as the Releases page; past is decided by date alone; the two release card components need not merge, but their past styling, progress display and reveal control should match.

Implementation plan (approved 2026-12-17):
1. Order milestones by due date, then ID, in the one listing every surface reads (`listMilestonesInDirectory`), and drop the Releases page's own ID sort.
2. One web helper decides past releases from the due date and the local day.
3. Shared UI pieces for both pages: the earlier-releases control (show three more, hide), the Today line, the Past label, the past card style and the compact progress meter.
4. Releases page: Unassigned starts collapsed; upcoming and past split by date; the Completed section goes away; cards use the compact progress meter; searching shows every past release with matches.
5. Kanban release lanes: same split and reveal, past lane headers styled as past; a release picked in the filter is always shown.
6. Tests for the listing order, the past rule and the reveal control; rendered QA in light and dark.

Verification (2026-12-17): implemented on tasks/back-813-release-timeline-and-calendar, based on tasks/design-adjustments. The listing order lives in `listMilestonesInDirectory` and is documented in CLI-INSTRUCTIONS. `ReleaseTimeline.tsx` holds the shared past rule, reveal control, Today line, Past label, past surface and progress meter. Past cards and lanes open compact; Unassigned starts collapsed but opens while searching. New tests in `web-release-timeline.test.tsx` and `due-date.test.ts`; rendered QA of both pages in light and dark. Full suite: 3547 pass, 9 fail. Eight of those also fail on tasks/design-adjustments; the ninth (`web-task-detail-deeplink`, which opened a row from Unassigned) now opens Unassigned first and passes. Awaiting owner review.

Rebase onto main after PR #10 (2026-12-17): the board's release filter is now a set of picked releases (the "is" milestone filter), so every picked past release stays shown. The reveal control counts only releases it brought back, so it no longer offers Hide when the one past release on screen is a picked one. The Releases page lost its own heading to the top bar; the Timeline | Calendar switch and the search now share one row.

Update: the Releases page offers the All Tasks filters in the top bar, with pills under the view row, carried between views like the other pages. Filters narrow each release's tasks the way search does; a release filter also picks which releases show, past ones included.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- SECTION:ACCEPTANCE:BEGIN -->
- [x] #1 The Releases page, Kanban release lanes and `backlog milestone list` order releases by due date, earliest first; releases without a due date follow, in ID order; Unassigned stays first
- [x] #2 A release is past when its due date is before the local day, whatever the state of its tasks; a release without a due date is never past
- [x] #3 The Unassigned tasks section on the Releases page starts collapsed
- [x] #4 On the Releases page and on the Kanban board grouped by release, past releases are hidden until asked for: one shared control above the upcoming releases shows the three most recent hidden past releases on each click, and hides them all again
- [x] #5 Shown past releases sit above the upcoming ones in date order, separated from them by a Today line, and are marked as past with the same muted background, dashed border and Past label on both pages, in light and dark themes
- [x] #6 Release cards on the Releases page show progress as the compact bar and percentage that Kanban release lanes use, at the right of the card header
- [x] #7 While searching on the Releases page, every past release with matching tasks is shown; on the board, a release picked in the release filter is shown even when past
- [x] #8 Tests cover the order, the past rule and revealing past releases three at a time; rendered QA covers both pages in light and dark themes
<!-- SECTION:ACCEPTANCE:END -->
