---
id: BACK-814
title: Add a calendar view to the Releases page
status: In Progress
assignee:
  - '@claude'
created_date: '2026-12-17T01:08:00Z'
updated_date: '2026-12-17T13:45:00Z'
labels: []
dependencies:
  - BACK-813
modified_files:
  - src/web/components/schema/EnumBadge.tsx
type: feature
ordinal: 427000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner request on 2026-12-17. The Releases page only lists releases one under another, so seeing how releases fall relative to each other, or finding the releases of a given month, means scrolling a long list. The owner wants the same releases on a calendar, switchable with the current list (to be called Timeline), with day cells compact enough that a few months fit on screen, and quick navigation to any month or year. Releases in the owner's tracker fall on Fridays, but other projects may use any day.

Implementation plan (approved 2026-12-17):
1. Add a Timeline | Calendar switch to the Releases page header, kept as `view=calendar` in the URL and remembered in local storage, like the board lane mode.
2. New calendar component: continuous Monday-first weeks from the week holding the 1st of the shown month to the end of the third month, each month labelled where it starts and today highlighted. Rows size to their content, so weeks without a release stay one line tall. Saturday and Sunday columns are narrower unless a shown release falls on a weekend.
3. A release card on its due date shows the name, task count, done percentage, the compact progress meter and a dot and count per status in use, with the past style from BACK-813.
4. Navigation: previous and next month, Today, and a month-and-year picker (year arrows over a 12-month grid).
5. Clicking a release card switches to Timeline, reveals it if past, scrolls to it and expands its tasks.
6. Releases without a due date are listed under the calendar.
7. Tests for date placement and navigation; rendered QA in light and dark.

Verification (2026-12-17): `ReleaseCalendar.tsx` with a Timeline | Calendar switch (`view=calendar` in the URL, last choice in local storage). On the owner tracker, weeks without a release are 25px and weeks with one 91px tall, so three months fit on one desktop screen. Covered by `web-release-timeline.test.tsx` (placement, navigation, picker, remembered view, open in timeline) and rendered QA in light and dark. Awaiting owner review.

Update (2026-12-17, owner feedback): every day is now the same size (equal columns, and equal rows tall enough for the fullest day, 100px on the owner tracker), replacing the compact empty weeks and narrow weekends noted above. Today has a blue background. A Releases | Tasks switch (`calendar=tasks` in the URL, remembered) shows each task on its own due date; a day lists three tasks, or two and "+N more", which opens the full list. Covered by `web-release-timeline.test.tsx`; rendered QA in light and dark.

Update (2026-12-17, second round of owner feedback): Saturday and Sunday columns are half as wide as weekdays, every other calendar month is shaded (by month, so a month keeps its shade while moving), and status dots on the calendar and the Releases timeline cards now use the app-wide status colours (`enumDotClass` in `EnumBadge.tsx`, Blocked in orange) instead of the page's own grey, blue and green guess. Covered by `web-release-timeline.test.tsx`; rendered QA in light and dark.

Update: the Releases | Tasks switch and the month controls sit on the view row, after the view switch and search, with the month controls flush right. The page keeps the month, so it survives a switch to the timeline and back. Filters apply to the calendar too.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- SECTION:ACCEPTANCE:BEGIN -->
- [x] #1 The Releases page switches between Timeline and Calendar views; the choice is kept in the URL and restored on the next visit
- [x] #2 The calendar shows a continuous run of Monday-first weeks covering three months from the shown month; weekdays share one width with Saturday and Sunday half as wide, every week has the same height, every other month is shaded, and today has a highlighted background
- [x] #3 Each dated release appears on its due date as a compact card with its name, task count, done percentage and a count per status; past releases are marked as in the timeline
- [x] #4 Controls move back and forward one month, return to the current month, and jump to any month and year
- [x] #5 Clicking a release in the calendar shows it in the Timeline view, revealed if past, scrolled into view and with its tasks expanded
- [x] #6 Releases without a due date are listed below the calendar
- [x] #7 A Releases | Tasks switch, kept in the URL and remembered, shows each task with a due date on that day as a mini card with its ID, title and a dot in its status colour; a day with more tasks than fit lists them all on request, and clicking a task opens it
- [x] #8 Status dots on the calendar and the Releases timeline use the same status colours as the rest of the app
- [x] #9 Tests cover placing releases and tasks on their dates, today, weekend widths, month shading, status dot colours, the full-day list and month navigation; rendered QA covers light and dark themes
<!-- SECTION:ACCEPTANCE:END -->
