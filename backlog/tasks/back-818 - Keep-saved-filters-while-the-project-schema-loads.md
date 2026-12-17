---
id: BACK-818
title: Keep saved filters while the project schema loads
status: Done
assignee:
  - '@claude'
created_date: '2026-12-17T10:36:00Z'
updated_date: '2026-12-17T10:47:00Z'
labels: []
dependencies:
  - BACK-817
modified_files:
  - src/test/web-shared-filter-navigation.test.tsx
  - src/web/components/schema/SchemaProvider.tsx
  - src/web/components/schema/useSharedFilterParams.ts
type: bug
ordinal: 429000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The browser renders with the built-in schema until the project's schema arrives. In that window the shared filter parameters were restored and saved using the built-in schema's filter names, so a saved filter on a field or setting the built-in schema lacks (a custom field, or the deadline switch when only the project's dates have overdue_when) was dropped from the URL and from storage. Opening /tasks/T-28 with due=soon&type=Localization saved left only type=Localization.

Outcome: SchemaProvider now says whether the project's schema is in (ready). It is ready at once when given a schema, as in exported snapshots and tests, and otherwise once its latest schema request lands or fails. useSharedFilterParams neither restores nor saves filters before then. The new test fails on the old code, which restored only status from the built-in schema. Checked on the client tracker: with due=soon&type=Localization saved, opening /tasks/T-28 directly now keeps both in the URL and in storage, with Due soon selected.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- SECTION:ACCEPTANCE:BEGIN -->
- [x] #1 Saved filters are restored and saved only once the project's schema has loaded, or failed to load, so filters the built-in schema does not know survive a fresh page load
- [x] #2 A page given its schema up front (exported snapshot, tests) restores saved filters on first render as before
- [x] #3 A test loads a page with no filters in its URL and a saved deadline and custom-field filter, and both are restored once the schema arrives
<!-- SECTION:ACCEPTANCE:END -->
