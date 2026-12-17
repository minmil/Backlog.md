---
id: BACK-815
title: Offer every field with values to pick as a task filter by default
status: Done
assignee:
  - '@claude'
created_date: '2026-12-17T05:22:00Z'
updated_date: '2026-12-17T05:30:00Z'
labels: []
dependencies: []
modified_files:
  - src/guidelines/task-schema.md
  - src/schema/default-task-schema.yml
  - src/schema/index.ts
  - src/schema/types.ts
  - src/test/task-filters.test.ts
  - src/test/task-schema.test.ts
  - src/test/web-board-filters.test.tsx
  - src/test/web-filters-cross-view.test.tsx
  - src/test/web-statistics-filters.test.tsx
  - src/test/web-task-filter-controls.test.tsx
  - src/test/web-task-project.test.tsx
  - src/utils/task-filters.ts
  - src/web/components/TaskFilterControls.tsx
  - src/web/hooks/useTaskFilters.ts
type: enhancement
ordinal: 426000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner feedback on 2026-12-17, after the Filter panel shipped in BACK-812.5: now that the panel lists the fields and their values, a view should not need a hand-written list of filter fields. Every field you can pick values from should be offered unless a view narrows it.

Context a future agent needs:

- Today a view offers its own `filters` list, else the schema's `task_filters`, else nothing (`filterKeys` in src/utils/task-filters.ts). The default schema written by `backlog init` carries a `task_filters` list.
- Some field types make no sense as a list of checkboxes: every date, number, sequence (such as a client reference) or task reference is close to unique. Free lists such as References and Documentation hold URLs and paths. Labels is the one free list worth filtering.
- The board's columns are the status, so status is not useful as a board filter.
- A filter on a field is written to the URL under the field's key. The pages read their own parameters too (`lang`, `lane`, `highlight`, `overdue`). Once every field is offered, a field with one of those keys would clash with that parameter. Field keys cannot contain a dot, so a dotted name cannot clash.
- The owner wants the panel's height kept reasonable: a fair number of fields visible, a search box when the list is long, and no growth with the list.

Outcome (2026-12-17):

- With no list, a view offers every visible field of type enum, multi-enum, bool, user, user-list or milestone-ref, and Labels, in schema order, then Overdue. The board leaves out status. The panel only shows fields with at least one value to pick.
- A field whose key is lang, lane, highlight or overdue is filtered under field.<key>; is not stays not.<key>.
- More than eight fields get a search box, focused on open. The panel's height is computed once when it opens from the field list and the longest value list, each capped at eight rows: 385px at most.
- Checked on the owner's tracker at 1440px: Statistics, which has no list, now offers 14 fields and Overdue with the search box, and filters through the server. Board and All Tasks keep their own lists and order. The panel stayed at 385px while searching and moving between fields.
- Tests: filter, schema, web, snapshot and statistics suites pass except the five history_group failures that predate this work.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- SECTION:ACCEPTANCE:BEGIN -->
- [x] #1 A view with no filters list and no task_filters offers, in the schema's field order, every field that is not hidden and has values to pick: choice, multi-choice, yes/no, person and release fields, and Labels
- [x] #2 The board's default leaves out status
- [x] #3 Dates, numbers, text, sequences, task references and free lists other than Labels are not offered by default, and no view offers a field that has no values to pick
- [x] #4 A view with a filters list, or with task_filters, offers exactly those fields in that order, as before
- [x] #5 A field whose key is one of the pages' own URL parameters can be filtered, and filtering it neither reads nor changes that parameter
- [x] #6 With more than eight fields, the panel's field list has a search box that narrows it by name and has focus when the panel opens
- [x] #7 The panel keeps one height while you move between its fields, and each of its two lists scrolls on its own past about eight rows
- [x] #8 The default schema no longer writes task_filters, and the schema guide describes the default
<!-- SECTION:ACCEPTANCE:END -->
