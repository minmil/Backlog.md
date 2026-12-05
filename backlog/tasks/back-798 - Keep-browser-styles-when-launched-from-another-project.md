---
id: BACK-798
title: Keep browser styles when launched from another project
status: Done
assignee:
  - '@codex'
created_date: '2026-12-05T13:35:00Z'
updated_date: '2026-12-05T13:47:00Z'
labels: []
dependencies: []
references:
  - src/web/styles/source.css
modified_files:
  - src/web/styles/source.css
  - README.md
type: bug
ordinal: 406000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Launching the source CLI from a separate Backlog data repository generates CSS without Tailwind utilities. The tasks page renders with giant unstyled icons even though the stylesheet returns HTTP 200. Plan: anchor Tailwind source detection to the web source directory and verify CSS plus browser rendering from the client-tracker working directory.

The source browser also needs the checkout bunfig.toml passed to Bun when launched from another project directory; README documents the command.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- SECTION:ACCEPTANCE:BEGIN -->
- [x] #1 Browser CSS includes utility classes when launched from a separate project directory
- [x] #2 Tasks page renders correctly from that directory and source checks pass
<!-- SECTION:ACCEPTANCE:END -->
