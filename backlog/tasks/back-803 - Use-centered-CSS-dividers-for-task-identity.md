---
id: BACK-803
title: Use centered CSS dividers for task identity
status: Done
assignee:
  - '@codex'
created_date: '2026-12-06T00:26:00Z'
updated_date: '2026-12-06T00:32:00Z'
labels: []
dependencies: []
references:
  - src/web/components/TaskDetailsModal.tsx
  - src/web/components/TaskRelationshipTree.tsx
  - src/web/components/TaskCard.tsx
modified_files:
  - src/web/components/task-identity.ts
  - src/web/components/TaskDetailsModal.tsx
  - src/web/components/TaskRelationshipTree.tsx
  - src/web/components/TaskCard.tsx
  - src/test/web-task-details-modal-subtasks.test.tsx
  - src/test/web-schema-board-card.test.tsx
type: enhancement
ordinal: 411000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The detail modal heading still prints pipe characters between the internal ID, configured reference, and title, even though task-map cards now use borders. The pipe glyphs sit too low relative to the text and leave identity presentation inconsistent across task surfaces.

Implementation plan: Define one reusable Tailwind class for a short border centered on an identity segment. Apply it to the internal ID and optional reference in the modal heading and map, and to the board card ID when a reference is present. Keep the title as a flexible truncating segment in the modal, and update focused assertions before browser verification.

Verification: Focused modal/map/board-card tests passed (15/15); bun run check:types passed; bun run check . completed with 47 existing warnings and 2 infos; git diff --check passed. Restarted the local browser and confirmed 12 px centered borders in the task header and map, and the same border beside the board card reference. No literal pipe appears in these identity displays.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- SECTION:ACCEPTANCE:BEGIN -->
- [x] #1 The task detail heading uses short vertically centered CSS dividers instead of pipe characters between visible identity parts
- [x] #2 Task map and board card identity displays use the same border treatment where multiple IDs appear; no ID/reference/title display uses literal pipes
- [x] #3 Optional references omit the extra divider and task title truncation remains usable
- [x] #4 Focused tests and browser checks cover the changed displays
<!-- SECTION:ACCEPTANCE:END -->
