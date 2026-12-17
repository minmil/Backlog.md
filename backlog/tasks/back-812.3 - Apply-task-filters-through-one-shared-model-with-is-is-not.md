---
id: BACK-812.3
title: Apply task filters through one shared model with is / is not
status: To Do
assignee: []
created_date: '2026-12-17T01:06:00Z'
labels: []
dependencies: []
parent_task_id: BACK-812
type: enhancement
ordinal: 422000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The browser applies the same filters in three ways. The Board filters in its own client code. All Tasks sends status, excluded status, priority and labels to the search endpoint and filters every other field in separate client code. Statistics sends `where` conditions that the server checks with the field registry, the same code the CLI `--where` option uses.

The three disagree at the edges:

- "Unassigned" appears to match nothing in All Tasks, because the value is split into a list before the check for it (read in the code, not yet reproduced).
- All Tasks treats a task on an archived milestone as having no milestone; the Board does not.
- For a field with several values, All Tasks needs the task value to be a list; the Board also accepts a single value.

Excluding values exists only for status, as the separate `exclude_status` filter. The owner wants any filter to take several values and be able to exclude them.

This task makes one filter model the only one: a field, "is" or "is not", and one or more values. It has the meaning the CLI already gives `--where key=a|b` and `--where key!=a|b`. No visible control changes here; the Filter button subtask adds the switch.

Proposed and awaiting the owner's approval: "status is not" replaces the separate Exclude status filter. A schema that still lists `exclude_status` stays valid.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- SECTION:ACCEPTANCE:BEGIN -->
- [ ] #1 A filter is a field, 'is' or 'is not', and one or more values: 'is' keeps tasks that have any of the values, 'is not' removes tasks that have any of them
- [ ] #2 The Board and All Tasks decide matches with the same function, built on the field registry's condition matching; Statistics sends the same conditions as where expressions
- [ ] #3 A test applies the same filter sets to the Board, All Tasks and Statistics and gets the same tasks, including 'Unassigned', 'no milestone', an archived milestone and a multi-value field
- [ ] #4 All Tasks filters the tasks it already holds and no longer calls the search endpoint to filter
- [ ] #5 A negated filter is recorded in the URL and in the saved selection, so it survives a reload and can be shared as a link
- [ ] #6 Existing filter links and saved selections keep working, including excludeStatus, which now reads as 'status is not'
- [ ] #7 A schema that lists exclude_status still validates; the entry makes status filterable and adds no second control
- [ ] #8 The default schema's filter list no longer contains exclude_status, and the schema guide describes is / is not
<!-- SECTION:ACCEPTANCE:END -->
