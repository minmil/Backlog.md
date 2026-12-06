---
id: BACK-801
title: Center task relationship map with clickable task cards
status: Done
assignee:
  - '@codex'
created_date: '2026-12-05T14:13:00Z'
updated_date: '2026-12-05T14:21:00Z'
labels: []
dependencies: []
references:
  - src/web/components/TaskRelationshipTree.tsx
modified_files:
  - src/web/components/TaskRelationshipTree.tsx
  - src/test/web-task-details-modal-subtasks.test.tsx
type: enhancement
ordinal: 409000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The task detail map currently presents parent, dependencies, dependents, and subtasks as a flat list. The user needs a stable spatial view centered on the open task, with clear relationship directions and direct navigation into any related task.

Implementation plan: Replace the flat list with five responsive lanes. Use one reusable card renderer, schema card_id_field for the optional reference, native buttons for navigation, and distinct border/background colors plus text labels for each relationship. Keep only direct dependency links; verify desktop and narrow layouts in the browser.

Verification: Focused modal suite passed (12 tests); type check, Biome check, and git diff check passed. In the live client tracker, T-40.2 showed parent above, prerequisite left, and current task centered; clicking the parent card opened T-40 in the same detail modal and recentered the map. At a 600px viewport, cards stacked without page overflow. Dependency and dependent lanes were covered by the focused rendered test, and missing tasks remained disabled.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- SECTION:ACCEPTANCE:BEGIN -->
- [x] #1 The current task is centered, with parent above, direct subtasks below, prerequisites left, and dependents right on desktop
- [x] #2 All task cards share an ID | configured reference | title and status layout, omit an absent reference, and use distinct relationship colors with readable labels
- [x] #3 Clicking or keyboard activating a related task opens that task detail in place; unresolved references remain visibly non-navigable
- [x] #4 The map remains usable at narrow widths and focused browser tests pass
<!-- SECTION:ACCEPTANCE:END -->
