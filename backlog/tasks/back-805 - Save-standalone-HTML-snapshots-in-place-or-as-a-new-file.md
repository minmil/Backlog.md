---
id: BACK-805
title: Save standalone HTML snapshots in place or as a new file
status: Done
assignee:
  - '@codex'
created_date: '2026-12-07T22:41:00Z'
updated_date: '2026-12-07T22:57:00Z'
labels: []
dependencies: []
references:
  - src/web/snapshot-backend.ts
  - src/web/components/Navigation.tsx
  - docs/html-snapshot.md
modified_files:
  - src/web/snapshot-backend.ts
  - src/web/contexts/OfflineModeContext.tsx
  - src/web/snapshot-main.tsx
  - src/web/components/Navigation.tsx
  - docs/html-snapshot.md
  - src/test/snapshot-save.test.ts
  - scripts/verify-html-snapshot.mjs
type: enhancement
ordinal: 413000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Reviewers open the exported dashboard from a Teams OneDrive folder and make light task updates. The current Save changes button always downloads another copy, so reviewers cannot intentionally update a selected local snapshot in place. Preserve the self-contained review artifact and its proposed edits for later import into the main backlog.

Implementation plan: 1. Split the offline header action into Save and Save As. 2. Use the browser file picker for explicit local writes, keep the selected handle for later saves, and refuse Save if that file changed since it was opened or last saved. 3. Keep Save As as a downloaded-copy fallback where the picker is unavailable. 4. Update the snapshot guide and verify the file round trip, cancellation, conflicts, and fallback.

Outcome: Replaced Save changes with Save and Save As. Save selects and reuses a local HTML file and refuses to overwrite one changed since it was opened or last saved. Save As selects a new file, or downloads a copy if direct writing is unavailable or denied. The Teams/OneDrive workflow and concurrent-edit limits are documented. Verification: snapshot save/backend tests 7 pass; generated HTML viewer tests 5 pass across 100/500/1000 tasks; browser export server test 1 pass; TypeScript, Biome, build, and git diff --check pass. A real Chromium file-picker run was unavailable because this workspace has no graphical browser, so the picker was exercised with DOM mocks.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- SECTION:ACCEPTANCE:BEGIN -->
- [x] #1 The exported viewer offers Save and Save As as separate actions.
- [x] #2 Save writes the current review state to the selected local HTML file and reuses that file on later saves, with clear handling of cancellation and failure.
- [x] #3 Save As creates a separately named self-contained HTML file and makes it the active save target when supported.
- [x] #4 The behavior remains usable when direct file writing is unavailable, and documentation explains the OneDrive workflow and its limits.
- [x] #5 Focused tests cover saved review data, target reuse, Save As, and failure paths.
<!-- SECTION:ACCEPTANCE:END -->
