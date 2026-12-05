---
id: BACK-799
title: Align milestone task cells with column headers
status: Done
assignee:
  - '@codex'
created_date: '2026-12-05T13:55:00Z'
updated_date: '2026-12-05T14:02:00Z'
labels: []
dependencies: []
references:
  - src/web/components/MilestonesPage.tsx
modified_files:
  - src/web/components/MilestonesPage.tsx
type: bug
ordinal: 407000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The milestone header and task rows share a grid template with ch-based widths but calculate those units at different inherited font sizes. On the client tracker release page, each row drifts increasingly to the right of its header. Plan: use a consistent grid font size and retain compact header label typography; verify measured column positions in the browser.

Verification: Browser measurements on the live client tracker showed 16px grid font sizing in headers and rows and zero horizontal offset for every column in both unassigned and release tables. Type checking, Biome check, and git diff check passed.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- SECTION:ACCEPTANCE:BEGIN -->
- [x] #1 Milestone task cells align with their headers in unassigned and release tables
- [x] #2 The source check passes and the release page is visually verified
<!-- SECTION:ACCEPTANCE:END -->
