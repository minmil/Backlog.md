---
id: BACK-817
title: Colour deadlines green, yellow and red from two thresholds per date field
status: Done
assignee:
  - '@claude'
created_date: '2026-12-17T09:35:00Z'
updated_date: '2026-12-17T11:49:00Z'
labels: []
dependencies:
  - BACK-816
modified_files:
  - src/guidelines/task-schema.md
  - src/schema/default-task-schema.yml
  - src/schema/field-registry.ts
  - src/schema/index.ts
  - src/schema/types.ts
  - src/test/field-registry.test.ts
  - src/test/task-filters.test.ts
  - src/test/web-milestone-columns-pills.test.tsx
  - src/test/web-schema-components.test.tsx
  - src/test/web-task-card-dates.test.tsx
  - src/utils/task-filters.ts
  - src/web/components/MilestoneTaskRow.tsx
  - src/web/components/TaskCard.tsx
  - src/web/components/TaskDetailsModal.tsx
  - src/web/components/TaskFilterControls.tsx
  - src/web/components/TaskList.tsx
  - src/web/components/schema/FieldValue.tsx
  - src/web/components/schema/HeaderField.tsx
  - src/web/components/schema/SchemaSidebar.tsx
type: enhancement
ordinal: 428000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Card borders and date colours followed two different hard-coded rules: the board border used due_date with fixed 3 and 7 day steps on every task not in its last status (amber when no date), while dates turned red only once overdue under the field's overdue_when. A date field with overdue_when now takes safe_days and warning_days (default 7 and 3): green while at least safe_days days are left, yellow while at least warning_days are left, red after that and once overdue. Dates show that colour wherever they appear, the board card's left border follows the core due_date, and Due soon keeps the yellow and red tasks.

Outcome: FieldRegistry.urgency gives safe, warning or urgent for a date while its overdue_when applies, from safe_days and warning_days (default 7 and 3). Dates take that colour on cards, tables, release rows and task details; the board border follows the core due_date only, and a missing date or a status outside the rule leaves no border (on the client tracker, cards in a status that its due_date rule leaves out lose the border they had). Due soon now means a yellow or red date on any deadline field. The default schema keeps due_date without a rule, because status names in a rule break validation once a project renames its statuses; its comment shows the rule. Checked on the client tracker: all 100 board cards have a border matching their due date colour (58 red, 1 yellow, 19 green, 22 without), Due soon shows 62, and task tables and details colour both deadline fields the same way.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- SECTION:ACCEPTANCE:BEGIN -->
- [x] #1 A date field with overdue_when accepts safe_days and warning_days; schema validation rejects them on other fields, negative or non-integer values, and warning_days above safe_days
- [x] #2 While overdue_when applies, a date reads green with at least safe_days days left, yellow with at least warning_days left, and red after that and once past; without the settings, 7 and 3 apply
- [x] #3 Board cards, task tables, release task rows and task details colour dates the same way
- [x] #4 A board card's left border takes the colour of its core due_date and shows nothing when the date is missing or its overdue_when does not apply
- [x] #5 The Due soon switch keeps tasks with a yellow or red date and Overdue keeps tasks with a past one
- [x] #6 The default schema's due date keeps no overdue rule, since renamed statuses would break it; its comment shows how to turn the colours on, and the task schema guide documents the settings
<!-- SECTION:ACCEPTANCE:END -->
