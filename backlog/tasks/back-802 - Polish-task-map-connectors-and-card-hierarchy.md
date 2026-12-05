---
id: BACK-802
title: Polish task map connectors and card hierarchy
status: Done
assignee:
  - '@codex'
created_date: '2026-12-05T14:37:00Z'
updated_date: '2026-12-05T14:55:00Z'
labels: []
dependencies: []
references:
  - src/web/components/TaskRelationshipTree.tsx
modified_files:
  - src/web/components/TaskRelationshipTree.tsx
  - src/test/web-task-details-modal-subtasks.test.tsx
type: enhancement
ordinal: 410000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The centered task map is usable, but literal pipe characters in cards look like text punctuation rather than layout. The relationships need visible connectors, subtasks need a clearer branch, and the parent card needs more room for its title.

Implementation plan: Render the ID, optional reference, and title as flex segments with border-right separators. Add small SVG arrow connectors in desktop grid gaps for parent-to-current, prerequisite-to-current, current-to-dependent, and current-to-subtasks. Give subtasks a bordered tree rail with indented card branches, and widen the parent lane while keeping its center aligned.

Verification: The focused modal suite passed (12 tests), type checking and Biome check passed, and git diff check was clean. Browser review showed border separators without pipe glyphs, visible parent and dependency arrows, a wider parent card, and an indented subtask rail. At 600px, cards remained readable without horizontal page overflow; desktop arrows hide at that width.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- SECTION:ACCEPTANCE:BEGIN -->
- [x] #1 Task card ID, optional reference, and title use CSS borders as separators without pipe characters
- [x] #2 Visible arrow connectors show dependency direction and parent/subtask relationships on desktop
- [x] #3 Subtask cards are indented as a branch and the parent card is wider than the current task card
- [x] #4 Desktop and narrow browser layouts remain legible and relevant tests pass
<!-- SECTION:ACCEPTANCE:END -->
