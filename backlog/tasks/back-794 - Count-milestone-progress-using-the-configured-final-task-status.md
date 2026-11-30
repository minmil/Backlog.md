---
id: BACK-794
title: Count milestone progress using the configured final task status
status: Done
assignee:
  - '@codex'
created_date: '2026-11-30T12:41:00Z'
updated_date: '2026-11-30T12:46:00Z'
labels: []
dependencies: []
references:
  - src/core/milestones.ts
  - src/web/components/MilestonesPage.tsx
modified_files:
  - src/web/utils/milestones.test.ts
  - src/test/web-milestones-page-unassigned-filter.test.tsx
  - src/core/milestones.ts
  - src/web/utils/milestones.ts
  - src/web/components/MilestonesPage.tsx
  - src/test/cli-milestone-management.test.ts
  - README.md
type: bug
ordinal: 402000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Milestones currently use status-name text matching, so a workflow whose final task status is Closed reports completed work as unfinished. Task completion elsewhere already follows the final configured status.

Implementation plan: Add a regression case with Closed as the final status and Done as a nonterminal status. Reuse the shared terminal-status rule in milestone buckets and every milestone-page completion view. Verify core, CLI, and rendered page behavior.

Verification: Milestone buckets and the milestone page now use the shared final-status rule. With [To Do, Done, Closed], only Closed contributes to progress; outcomes remain separate. Core and rendered-page regressions: 19 passing. CLI milestone management: 11 passing with Git write access. Type check, Biome, and git diff --check pass. The status-order rule is documented in README.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- SECTION:ACCEPTANCE:BEGIN -->
- [x] #1 Milestone progress and completion use the last configured task status, including a custom final status without Done in its name
- [x] #2 The milestone page uses the same final-status rule for filtered progress and task rows
- [x] #3 Regression coverage confirms a nonterminal Done status does not count as complete when Closed is final
<!-- SECTION:ACCEPTANCE:END -->
