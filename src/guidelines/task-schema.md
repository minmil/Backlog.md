## Task Schema Guide

`backlog/task-schema.yml` describes a project's tasks: who works on them (`users`), what each task records (`fields`), the sections of its body (`sections`), and what each browser view shows (`ui`). `backlog init` writes a default schema; without the file, that default applies. `backlog schema validate` checks the file against the rules below.

### From a use case to a schema

1. Start from the complete example at the end of this guide, or from the file `backlog init` wrote. Keep every core field, and only change the attributes that this guide says are allowed.
2. List what the team records on each task. Use a core field whenever its meaning fits, and change its `label` and `values` to the team's words. For example, use `type` for the kind of work, `project` for a client, product, or team, `assignee` for owners, and `due_date` for the deadline. Add a custom field only for what no core field covers.
3. Give each custom field a type from Field types. Use `enum` when the answers come from a fixed list, `bool` for yes/no, and `date` for days.
4. Set the `status` values in workflow order. They become the board columns, and the last one means the task is finished. Add `outcomes` when it matters why a task was finished.
5. List the people under `users` with exactly one `default`, or leave `users: []` to accept any handle.
6. Declare the body `sections`: free text, checklists, dated updates, and the automatic history.
7. Choose what each view shows under `ui`.
8. Run `backlog schema validate`. Each problem is printed as `key: message`, for example `ui.task_filters: Unknown field side`. Fix it and run the command again until it prints that the schema and stored tasks are valid. Then run `backlog schema` to read the result back.

### Top level

| Key | Required | Contents |
| --- | --- | --- |
| `users` | yes | List of people; may be empty. |
| `fields` | yes | Mapping of field key to field definition, in display order. |
| `sections` | yes | Mapping of section ID to section definition, in display order. |
| `ui` | yes | What each browser view shows. |

Any other top-level key is an error.

### `users`

| Attribute | Required | Purpose |
| --- | --- | --- |
| `handle` | yes | `@` followed by letters, numbers, `.`, `_` or `-`. Tasks store this handle. |
| `name` | yes | The name every view shows. |
| `initials` | no | One to three characters, used where a view is set to `user_display: initials`. Without it, initials come from the first and last words of the name. |
| `default` | no | `true` on exactly one user when the list is not empty. That user is the reporter, the update author, and the default assignee when none is given. |

Handles must be unique. With users listed, every user field, user condition, and update author must name one of them. With `users: []`, any handle is accepted.

### `fields`

Each key is the name a task file stores the value under. Custom keys match `^[a-z][a-z0-9_]{0,39}$`. Fields appear in the task view in declaration order unless `ui.task_detail` says otherwise.

#### Core fields

Backlog depends on these fields. Each one must be declared, with `core: true` and exactly this type. The fields marked managed also need `managed: true`: Backlog sets their values and nobody edits them.

| Key | Type | Managed | Purpose |
| --- | --- | --- | --- |
| `id` | `id` | yes | The task ID. Keep it `hidden: true, required: true`. |
| `title` | `text` | | The task title. Keep it `required: true`. |
| `status` | `enum` | | Where the task is in the workflow. The values are the board columns, in order, and the last value means finished. Milestone progress counts tasks in that last status. |
| `assignee` | `user-list` | | Owners. |
| `reporter` | `user` | | Who raised the task. |
| `created_date` | `datetime` | yes | When the task was created. |
| `updated_date` | `datetime` | yes | When the task last changed. |
| `due_date` | `date` | | The deadline. |
| `labels` | `string-list` | | Free tags. Here `values` is an optional list of suggestions, not a limit. |
| `milestone` | `milestone-ref` | | The milestone the task belongs to. |
| `dependencies` | `task-ref-list` | | Tasks this one waits on. |
| `references` | `string-list` | | Links or external IDs. |
| `documentation` | `string-list` | | Related documents. |
| `modified_files` | `string-list` | | Files the work changed. Usually hidden. |
| `parent_task_id` | `task-ref` | | The parent of a subtask. |
| `subtasks` | `task-ref-list` | yes | Child tasks, kept by Backlog. Usually hidden. |
| `priority` | `enum` | | Priority. |
| `type` | `enum` | | The kind of work. |
| `project` | `enum` | | A client, product, team, or area. It is the only enum that may have an empty `values` list; keep it hidden then. |
| `ordinal` | `number` | yes | Manual order within a board column. |
| `onStatusChange` | `text` | | A shell command run when this task's status changes. Usually hidden. |
| `branch` | `text` | yes | The Git branch, computed and never stored. Keep it hidden. |

On a core field you may change `label`, `description`, `values`, `default`, `required`, `hidden`, `lang`, `track_changes`, and, on `due_date`, `overdue_when`, `safe_days`, and `warning_days`. You may not change its key or type. Custom fields cannot use `core` or `managed`.

#### Field types

| Type | Value | Notes |
| --- | --- | --- |
| `id` | A task ID | Only for `id`. |
| `text` | One line of text | |
| `bool` | `true` or `false` | |
| `number` | A number | |
| `date` | `YYYY-MM-DD` | Can be overdue and coloured; see `overdue_when`. |
| `datetime` | `YYYY-MM-DD HH:mm` in UTC | Used by the managed created and updated dates. |
| `enum` | One of `values` | Input ignores case; the declared spelling is stored. Values sort in declared order. |
| `multi-enum` | A list drawn from `values` | |
| `string-list` | A list of free text | |
| `user` | One user handle | Shown by name, or as initials where a view asks for them. |
| `user-list` | A list of user handles | |
| `task-ref` | The ID of an existing task | |
| `task-ref-list` | A list of task IDs | |
| `milestone-ref` | The ID of an existing milestone | |
| `sequence` | A permanent reference such as `ACME-007` | Backlog assigns it; see Sequences. |

Only fields of these types can be filters: `enum`, `multi-enum`, `bool`, `date`, `user`, `user-list`, `string-list`, `milestone-ref`, and `sequence`.

#### Field attributes

| Attribute | Applies to | Purpose |
| --- | --- | --- |
| `type` | every field | Required. One of the types above. |
| `label` | every field | The name views show. Defaults to the key. |
| `description` | every field | Help text, printed by `backlog schema`. |
| `core` | core fields | Must be `true` on each core field, and is not allowed on any other field. |
| `managed` | core fields | Must be `true` on `id`, `created_date`, `updated_date`, `subtasks`, `ordinal`, and `branch`, and is not allowed on any other field. |
| `hidden` | every field | Kept in task files and JSON, but not shown in the browser. A hidden field cannot be listed under `ui`; the one exception is `id` in table columns. |
| `required` | every field | A task cannot be created without a value, and the value cannot be cleared. `backlog schema validate` reports stored tasks that lack one. |
| `default` | every field except `sequence` | The value a new task gets when none is given. It must be valid for the type: a handle for `user`, a list for `user-list` and `multi-enum`, and `YYYY-MM-DD` for `date`. A required field cannot default to empty text. |
| `values` | `enum`, `multi-enum`, `labels` | The allowed values, in order, unique ignoring case. Required and not empty for enums, except `project`. |
| `track_changes` | every field | Records every change to the value in the history section. |
| `overdue_when` | `date` | A condition (see Conditions). While the task matches it, the date is coloured by the days left (see `safe_days`) and a past date shows as overdue; `backlog task list --overdue <field>` lists those tasks. Without it, a date is never overdue or coloured. |
| `safe_days` | `date` with `overdue_when` | With at least this many days left, the date reads green; with fewer, yellow. Default 7. Board cards take the colour of `due_date` as their left border. |
| `warning_days` | `date` with `overdue_when` | With fewer than this many days left, and once past, the date reads red. Default 3; 0 keeps red for overdue dates. It cannot be more than `safe_days`. |
| `lang` | every field | A language tag such as `en`, `ja`, or `fr`. See Translations. |
| `translation_of` | every field | The key of the field this one translates. |
| `outcomes` | `status` | See Status outcomes. |
| `outcome_date` | `status` | See Status outcomes. |
| `outcome_clears` | `status` | See Status outcomes. |
| `scope` | `sequence` | See Sequences. |
| `prefixes` | `sequence` | See Sequences. |
| `pad` | `sequence` | See Sequences. |
| `assign_when` | `sequence` | See Sequences. |

Any other attribute is an error.

#### Status outcomes

The last status value means finished. To record why a task finished, add these attributes to `status`:

- `outcomes`: a non-empty list such as `[Delivered, Declined, Duplicate]`. Backlog adds an `outcome` field holding one of these values, shown when a task is in the last status.
- `outcome_date: true` (needs `outcomes`): Backlog adds a managed `outcome_date` field holding the day the task reached the last status.
- `outcome_clears` (needs `outcomes`): fields emptied when a task reaches the last status, such as a "next step" field. These fields cannot be required, managed, a sequence, or `status`.

Do not declare `outcome` or `outcome_date` yourself, because those keys are reserved. You can still list them under `ui`, like any other field. Outcomes do not change milestone progress, which counts every task in the last status.

#### Sequences

A `sequence` field gives a task a permanent reference such as `ACME-007`, numbered separately for each value of an enum field. Clients or other teams can then quote a stable number.

| Attribute | Required | Purpose |
| --- | --- | --- |
| `scope` | yes | An `enum` field whose value picks the prefix, often `project`. |
| `prefixes` | yes | One prefix for every scope value, for example `{Acme: ACME, Globex: GLX}`. Each prefix matches `^[A-Z][A-Z0-9]{1,9}$`, and no two are the same. |
| `pad` | yes | Digits in the number, from 1 to 6. With `pad: 3`, the number is written `007`. |
| `assign_when` | no | A condition (see Conditions). Without it, every task gets a reference. |

Backlog assigns the next number when a task is saved with its scope set and its `assign_when` condition met. Drafts get no reference until they are promoted. A reference never changes once assigned, and a sequence cannot have a `default`. Show one beside the task ID with `ui.board.card_id_field` and `ui.task_detail.header.reference_field`.

#### Conditions

`overdue_when` and `assign_when` take a mapping from field key to an allowed value or a list of allowed values:

```yaml
overdue_when: {status: [To Do, In Progress]}
assign_when: {client_facing: true}
```

A task matches when every listed field matches, and a field matches when its value is one of the allowed ones. For a list field, one shared value is enough. Condition fields must be `enum`, `multi-enum`, `bool`, or `user-list`, and the values must be valid for them.

#### Translations

To keep a value in two languages, declare the second as its own field (or section) of the same type (or kind), with `lang` and `translation_of`:

```yaml
title: {type: text, core: true, required: true, label: Title, lang: en}
title_fr: {type: text, label: Title (FR), lang: fr, translation_of: title}
```

A translation needs a `lang`. The languages found in the schema become the display languages for `--lang` reads and the browser's language switch. The language of `title`, or else the first language found, is the default. `backlog i18n missing` lists tasks whose translations are empty.

### `sections`

Sections are the parts of a task's body, in display order. Section IDs match `^[a-z][a-z0-9_]{0,39}$`.

| Kind | Purpose |
| --- | --- |
| `markdown` | Free text. A section with the ID `description` is what `-d` / `--description` writes. |
| `checklist` | Items that can be checked off, such as acceptance criteria. |
| `update` | Dated updates written by people. Declare at most one. |
| `history` | The automatic record of creation and of changes to fields or checklists with `track_changes: true`. Declare at most one. |
| `log` | The older name for `update`. In a schema without a `history` section, a `log` section also receives the tracked changes. |

| Attribute | Required | Purpose |
| --- | --- | --- |
| `kind` | yes | One of the kinds above. |
| `title` | yes | The heading written in the task file and shown in views. |
| `description` | no | Help text, printed by `backlog schema`. |
| `lang`, `translation_of` | no | As for fields; a translation must have the same kind. |
| `required` | no | `true` or `false`. Accepted, but not enforced yet. |
| `track_changes` | no | On a checklist, record its previous and new state in History. Omit it or set `false` to leave checklist edits out of History. |

Browser task-detail edits save immediately. History keeps one net change for each open detail session: reversing a tracked change before closing the detail removes it from that entry. Opening another task or reopening the detail starts a new entry. CLI edits record their tracked changes per command.

### `ui`

Each setting below lists field keys. Every listed field must be declared and not hidden, and may appear only once in a list. Filters only accept the filterable types.

Kanban, All Tasks, and Statistics offer as filters every field that is not hidden and has values to pick, in the order of `fields`: `enum`, `multi-enum`, `bool`, `user`, `user-list`, and `milestone-ref` fields, and `labels`. Kanban leaves out `status`, which is already its columns. A field with no values to pick, neither declared nor on any task, is not offered. To choose and order a view's filters, give it a `filters` list under `board`, `task_list`, or `statistics`. An older `task_filters` list does the same for every view without a list of its own.

A filter keeps the tasks whose field is one of the chosen values, or with is not, none of them; it can also choose tasks where the field is empty. Selections carry between the views that offer the same field and survive a browser reload. A selection on a field a view does not offer is ignored there and kept for the views that offer it. Reset filters clears the current view's filters only. Releases, drafts, task details, and document and decision views do not apply these filters. When at least one date field defines `overdue_when`, each view also shows All / Due soon / Overdue beside its Filter button: Overdue keeps the tasks with a past date whose `overdue_when` applies, and Due soon keeps the tasks with a yellow or red date, overdue ones included. It needs no list entry; an older `overdue` entry is still accepted and adds nothing. An older `exclude_status` entry is still accepted and adds nothing: the status filter's is not covers it.

The page address carries the filters, one parameter per value: `status=To%20Do&status=Done` for is, `not.status=Done` for is not, and `__none` for an empty field, as in `milestone=__none`. The deadline choice is `due=soon` or `due=overdue`; an older `overdue=1` reads as `due=overdue`. A field whose key is one of the page's own parameters, `lang`, `lane`, `highlight`, `due`, or `overdue`, is written as `field.<key>`, as in `field.lang=fr`.

#### `board`

| Setting | Required | Purpose |
| --- | --- | --- |
| `card_fields` | yes | Fields on each card. Cards group pills, lists, and footer values, and keep the listed order within each group. The task ID and title are always shown, so do not list `id` or `title`. |
| `card_id_field` | no | A visible `sequence` field shown beside the task ID. |
| `user_display` | no | `name` (default) or `initials`: how cards show people. |
| `filters` | no | The board's filters, in order, in place of the default. |

#### `task_list`

The All Tasks table.

| Setting | Required | Purpose |
| --- | --- | --- |
| `frozen_columns` | no | Leading columns that stay in place while the table scrolls sideways. With this set, the table shows exactly the listed columns. |
| `columns` | yes | The other columns, in order. A field goes in `frozen_columns` or `columns`, never both. Without `frozen_columns`, `id` and `title` are added at the front if neither is listed. |
| `user_display` | no | `name` (default) or `initials`. |
| `filters` | no | The All Tasks filters, in order, in place of the default. |

People can resize columns in the browser; widths are kept per browser, not in the schema.

#### `statistics`

| Setting | Required | Purpose |
| --- | --- | --- |
| `filters` | no | The Statistics filters, in order, in place of the default. |

#### `milestone_tasks`

The task tables under each milestone.

| Setting | Required | Purpose |
| --- | --- | --- |
| `columns` | yes | Columns in exact order. List `id` or `title` only if you want them. |
| `user_display` | no | `name` (default) or `initials`. |

#### `task_detail`

The task view, and the edit and create forms.

| Setting | Required | Purpose |
| --- | --- | --- |
| `field_order` | unless `field_sections` is set | Fields placed first in the side panel; the other visible fields follow in declaration order. An empty list keeps declaration order. |
| `field_sections` | no | Named groups for the side panel, as a list of `{title, fields}`. The task view shows only the listed fields; edit and create add an "Other fields" group with the rest. Use either `field_order` or `field_sections`, and list each field only once. |
| `header` | no | What the header shows. Without it, the header shows only the ID and title. |

`header` settings:

| Setting | Purpose |
| --- | --- |
| `fields` | The row under the title, as groups separated by a divider, for example `[[status, priority], [due_date, assignee]]`. A flat list is one group. Dates read relative to today, enums show as pills, and people show by name. Do not list `id` or `title`. |
| `reference_field` | A visible `sequence` shown beside the task ID. |
| `parent_fields` | Fields shown beside the parent task link on a subtask. |

Translations always appear beside their source field. People show by name in the task view whatever `user_display` says.

Older schemas may use `board.card`, `board.card_id`, `milestones.row`, `detail.order`, and `ui.milestones` / `ui.detail`. These still load, but new schemas should use the names above, and the old and new name of a setting cannot both be set.

### Changing a schema that already has tasks

- `backlog schema validate` checks the schema and then every stored task, draft, and archived task. Errors make it exit with status 1. Warnings, such as a reference whose prefix no longer matches its scope, do not.
- If you remove an enum value or a user, tasks that still use it are reported. Update them with `backlog task edit <id> --field key=value`.
- If you rename a field key, the values stay in the task files under the old key, which is no longer shown. Set the new key on each task.
- Sequence references are permanent. A new scope value needs a new prefix. Changing a prefix leaves existing references as they are, and `backlog schema validate` warns about each one.
- A core field cannot be removed, and its type cannot change.
- The old `config.yml` keys `statuses`, `default_status`, `labels`, `types`, `priorities`, `projects`, `default_assignee`, `default_reporter`, and `definition_of_done` must move into this file; the error names where each one goes.

### Complete example

Use case: a small web agency builds sites for two clients, Acme and Globex. Requests are a Change, a Bug, or a Question. Each has an owner, a due date that is overdue until the request is closed, and an estimate in hours. A client-facing request gets a per-client number that the client quotes back. Titles and descriptions are in English, with French versions for Globex. When a request closes, the team records whether it was Delivered, Declined, or a Duplicate, and on which day. The board shows the client and the kind of request, and the table keeps the ID and title in view while scrolling.

```yaml
users:
  - {handle: "@sam", name: Sam Rivera, default: true}
  - {handle: "@lee", name: Lee Park, initials: LP}

fields:
  id: {type: id, core: true, managed: true, hidden: true, required: true}
  title: {type: text, core: true, required: true, label: Title, lang: en}
  title_fr: {type: text, label: Title (FR), lang: fr, translation_of: title}
  status: {type: enum, core: true, required: true, values: [New, In Progress, Waiting on Client, Closed], default: New, outcomes: [Delivered, Declined, Duplicate], outcome_date: true, outcome_clears: [waiting_on], track_changes: true}
  assignee: {type: user-list, core: true, label: Owner, track_changes: true}
  reporter: {type: user, core: true, label: Reporter}
  created_date: {type: datetime, core: true, managed: true, required: true, label: Created}
  updated_date: {type: datetime, core: true, managed: true, label: Updated}
  due_date: {type: date, core: true, label: Due, overdue_when: {status: [New, In Progress, Waiting on Client]}}
  labels: {type: string-list, core: true, label: Labels, values: []}
  milestone: {type: milestone-ref, core: true, label: Milestone}
  dependencies: {type: task-ref-list, core: true, label: Dependencies}
  references: {type: string-list, core: true, label: References}
  documentation: {type: string-list, core: true, label: Documentation}
  modified_files: {type: string-list, core: true, hidden: true, label: Modified files}
  parent_task_id: {type: task-ref, core: true, label: Parent task}
  subtasks: {type: task-ref-list, core: true, managed: true, hidden: true, label: Subtasks}
  priority: {type: enum, core: true, values: [High, Normal, Low], default: Normal, label: Priority}
  type: {type: enum, core: true, values: [Change, Bug, Question], label: Request}
  project: {type: enum, core: true, values: [Acme, Globex], label: Client}
  ordinal: {type: number, core: true, managed: true, label: Ordinal}
  onStatusChange: {type: text, core: true, hidden: true, label: On status change}
  branch: {type: text, core: true, managed: true, hidden: true, label: Branch}
  client_facing: {type: bool, default: true, label: Client facing}
  client_ref: {type: sequence, label: Client no., scope: project, prefixes: {Acme: ACME, Globex: GLX}, pad: 3, assign_when: {client_facing: true}}
  estimate_hours: {type: number, label: Estimate (h)}
  waiting_on: {type: text, label: Waiting on, description: Who or what the request is waiting for}
  go_live: {type: date, label: Go-live}

sections:
  description: {kind: markdown, title: Description, lang: en}
  description_fr: {kind: markdown, title: Description (FR), lang: fr, translation_of: description}
  acceptance: {kind: checklist, title: Acceptance Criteria}
  updates: {kind: update, title: Updates}
  history: {kind: history, title: History}

ui:
  board:
    card_id_field: client_ref
    card_fields: [type, project, priority, due_date, assignee]
    filters: [project, type, assignee, priority, client_facing]
  task_list:
    frozen_columns: [id, title]
    columns: [client_ref, status, project, type, priority, assignee, due_date, estimate_hours, go_live, outcome]
    user_display: initials
  milestone_tasks:
    columns: [client_ref, title, status, assignee]
  task_detail:
    header:
      reference_field: client_ref
      fields: [[status, priority], [due_date, assignee, project]]
      parent_fields: [status]
    field_sections:
      - title: Request
        fields: [status, type, project, client_facing, client_ref, priority]
      - title: Schedule
        fields: [assignee, due_date, go_live, estimate_hours, waiting_on]
```
