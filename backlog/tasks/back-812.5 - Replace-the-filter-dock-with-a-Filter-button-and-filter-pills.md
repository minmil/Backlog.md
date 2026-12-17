---
id: BACK-812.5
title: Replace the filter dock with a Filter button and filter pills
status: To Do
assignee: []
created_date: '2026-12-17T01:07:00Z'
labels: []
dependencies: []
references:
  - prototypes/header-layout-3.html
parent_task_id: BACK-812
type: enhancement
ordinal: 424000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The filter dock is a bordered panel that shows every configured filter as its own dropdown, whether or not it is in use. It takes 162px of height on the Board and the owner finds it too prominent.

The agreed mock shows only the filters in use. A Filter button in the top bar opens one panel: the view's fields on the left, the values of the chosen field on the right. Each filter in use is a pill below the view row; pills get the full width of the page and wrap onto further lines, pushing the content down. The Reset filters link sits next to the result count.

This task replaces the dock, the per-field filter control and the label dropdown with that single implementation. It relies on the shared filter model for is / is not and on the per-view lists for which fields a view offers.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- SECTION:ACCEPTANCE:BEGIN -->
- [ ] #1 On the Board, All Tasks and Statistics the top bar shows a Filter button at the left end of its right-hand group, followed by a thin vertical separator; on other pages, and on a view with no filters configured, the button is absent and the controls to its right keep their position
- [ ] #2 The button shows the number of filters in use in a soft-tinted badge, and no badge at zero
- [ ] #3 The button opens a panel listing the view's filter fields on the left and, for the chosen field, its values as checkboxes on the right with an 'is / is not' switch and Clear; a change applies at once and the panel stays open
- [ ] #4 Value lists offer the field's declared values, or the values found on the tasks when none are declared; assignee keeps 'Unassigned' and milestone keeps its 'no milestone' choice; a list of more than eight values has a search box
- [ ] #5 Overdue is one entry in the field list that turns on and off without a value list
- [ ] #6 Each filter in use is a pill on full-width lines below the view row, reading the field, 'not' when negated, and its values, or 'N selected' beyond two; pills wrap onto further lines and push the content down
- [ ] #7 Clicking a pill opens that field's value list at the pill; the pill's close button removes the filter
- [ ] #8 A 'Reset filters' link appears next to the count only while a filter is in use; Statistics shows the link and the pills without a count
- [ ] #9 The panel and the value lists work by keyboard: arrow keys move, Space toggles, Escape closes and returns focus to what opened them; controls have accessible names and the is / is not switch announces its state
- [ ] #10 The filter dock, the per-field filter control and the label dropdown are removed; one value-list component serves the panel and the pills
- [ ] #11 Filtering works the same in an exported snapshot
- [ ] #12 Automated tests cover choosing several values, negating, removing by pill, Reset, carrying a selection between views, and keyboard use
<!-- SECTION:ACCEPTANCE:END -->
