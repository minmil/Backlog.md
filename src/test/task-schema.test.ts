import { afterEach, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
	assertCoreRegistryMatchesSerializer,
	getDefaultTaskSchema,
	getDefaultTaskSchemaText,
	loadTaskSchema,
	parseTaskSchema,
} from "../schema/index.ts";
import { validateTaskFiles } from "../schema/validate-tasks.ts";

const temporaryDirectories: string[] = [];
afterEach(() => {
	for (const directory of temporaryDirectories.splice(0)) rmSync(directory, { recursive: true, force: true });
});

function projectFiles(config = "project_name: Example\n"): string {
	const directory = mkdtempSync(join(tmpdir(), "backlog-schema-"));
	temporaryDirectories.push(directory);
	writeFileSync(join(directory, "task-schema.yml"), getDefaultTaskSchemaText());
	writeFileSync(join(directory, "config.yml"), config);
	return directory;
}

function altered(before: string, after: string): string {
	const source = getDefaultTaskSchemaText();
	expect(source).toContain(before);
	return source.replace(before, after);
}

describe("task schema", () => {
	test("shipped schemas parse and the core keys track the serializer", () => {
		assertCoreRegistryMatchesSerializer();
		const schema = getDefaultTaskSchema();
		expect(schema.fields.ordinal?.hidden).toBeUndefined();
		expect(schema.fields.project?.values).toEqual([]);
		const example = readFileSync(join(import.meta.dir, "../../docs/examples/operations-tracker-schema.yml"), "utf8");
		expect(parseTaskSchema(example).fields.tech_action?.track_changes).toBe(true);
	});

	test("checklist History tracking is opt-in and type checked", () => {
		expect(getDefaultTaskSchema().sections.acceptance?.track_changes).toBeUndefined();
		const tracked = altered(
			"acceptance: {kind: checklist, title: Acceptance Criteria}",
			"acceptance: {kind: checklist, title: Acceptance Criteria, track_changes: true}",
		);
		expect(parseTaskSchema(tracked).sections.acceptance?.track_changes).toBe(true);
		expect(() => parseTaskSchema(tracked.replace("track_changes: true", "track_changes: yes"))).toThrow(
			/sections.acceptance.track_changes/,
		);
		expect(() => parseTaskSchema(tracked.replace("kind: checklist", "kind: update"))).toThrow(
			/sections.acceptance.track_changes/,
		);
	});

	test("core fields may retain attributes but cannot be removed", () => {
		expect(parseTaskSchema(altered("label: Assignee", "label: Owner")).fields.assignee?.label).toBe("Owner");
		expect(() =>
			parseTaskSchema(
				altered("  subtasks: {type: task-ref-list, core: true, managed: true, hidden: true, label: Subtasks}\n", ""),
			),
		).toThrow(/Missing core field/);
	});

	test("core field types are fixed", () => {
		expect(getDefaultTaskSchema().fields.status?.type).toBe("enum");
		expect(() => parseTaskSchema(altered("status: {type: enum", "status: {type: text"))).toThrow(
			/Core field type must be enum/,
		);
	});

	test("enum defaults must be allowed values", () => {
		expect(getDefaultTaskSchema().fields.status?.default).toBe("To Do");
		expect(() => parseTaskSchema(altered("default: To Do", "default: Blocked"))).toThrow(/fields.status.default/);
	});

	test("UI entries must name declared visible fields", () => {
		expect(getDefaultTaskSchema().ui.board.card_fields).toContain("priority");
		expect(() => parseTaskSchema(altered("card_fields: [type,", "card_fields: [unknown,"))).toThrow(
			/Unknown field unknown/,
		);
		expect(() => parseTaskSchema(altered("card_fields: [type,", "card_fields: [branch,"))).toThrow(
			/Hidden field branch/,
		);
		expect(
			parseTaskSchema(altered("columns: [id, title, status, priority]", "columns: [status, id, priority]")).ui
				.milestone_tasks.columns,
		).toEqual(["status", "id", "priority"]);
	});

	test("task detail field sections preserve order and reject invalid references", () => {
		const sectioned = altered(
			"    field_order: []",
			"    field_sections:\n      - title: Workflow\n        fields: [status, assignee]\n      - title: Planning\n        fields: [due_date]",
		);
		const schema = parseTaskSchema(sectioned);
		expect(schema.ui.task_detail.field_sections).toEqual([
			{ title: "Workflow", fields: ["status", "assignee"] },
			{ title: "Planning", fields: ["due_date"] },
		]);
		expect(() => parseTaskSchema(sectioned.replace("[due_date]", "[unknown]"))).toThrow(/Unknown field unknown/);
		expect(() => parseTaskSchema(sectioned.replace("[due_date]", "[status]"))).toThrow(
			/must not repeat across sections/,
		);
		expect(() =>
			parseTaskSchema(sectioned.replace("    field_sections:", "    field_order: []\n    field_sections:")),
		).toThrow(/either field_order or field_sections/);
	});

	test("legacy UI layout names normalize to the canonical names", () => {
		const legacy = getDefaultTaskSchemaText()
			.replace("card_fields:", "card:")
			.replace("  milestone_tasks:\n    columns:", "  milestones:\n    row:")
			.replace("  task_detail:\n", "  detail:\n")
			.replace("    field_order:", "    order:");
		const schema = parseTaskSchema(legacy);
		expect(schema.ui.board.card_fields).toContain("priority");
		expect(schema.ui.milestone_tasks.columns).toEqual(["id", "title", "status", "priority"]);
		expect(schema.ui.task_detail.field_order).toEqual([]);
		expect(() => parseTaskSchema(legacy.replace("    card: [", "    card_fields: [type]\n    card: ["))).toThrow(
			/Use either card_fields or card/,
		);
		expect(() =>
			parseTaskSchema(legacy.replace("  milestones:\n", "  milestone_tasks: {columns: [id]}\n  milestones:\n")),
		).toThrow(/Use either milestone_tasks or milestones/);
	});

	test("task list frozen columns are a distinct leading field list", () => {
		const configured = getDefaultTaskSchemaText()
			.replace("frozen_columns: []", "frozen_columns: [id, title]")
			.replace("columns: [id, title, status, priority, ordinal", "columns: [status, priority, ordinal");
		const schema = parseTaskSchema(configured);
		expect(schema.ui.task_list.frozen_columns).toEqual(["id", "title"]);
		expect(schema.ui.task_list.columns.slice(0, 2)).toEqual(["status", "priority"]);
		expect(() =>
			parseTaskSchema(configured.replace("columns: [status, priority", "columns: [id, status, priority")),
		).toThrow(/either frozen_columns or columns/);
		expect(
			parseTaskSchema(configured.replace("    frozen_columns: [id, title]\n", "")).ui.task_list.frozen_columns,
		).toEqual([]);
	});

	test("board card ID accepts one visible sequence field", () => {
		const sequenceSchema = altered(
			"  priority: {type: enum",
			"  client_ref: {type: sequence, label: Client ID, scope: status, prefixes: {To Do: TD, In Progress: IP, Done: DN}, pad: 3}\n  priority: {type: enum",
		);
		const configured = sequenceSchema.replace("  board:\n", "  board:\n    card_id_field: client_ref\n");
		expect(parseTaskSchema(configured).ui.board.card_id_field).toBe("client_ref");
		expect(parseTaskSchema(configured.replace("card_id_field:", "card_id:")).ui.board.card_id_field).toBe("client_ref");
		expect(getDefaultTaskSchema().ui.board.card_id_field).toBeUndefined();
		expect(() => parseTaskSchema(configured.replace("card_id_field: client_ref", "card_id_field: missing"))).toThrow(
			/ui.board.card_id_field/,
		);
		expect(() => parseTaskSchema(configured.replace("card_id_field: client_ref", "card_id_field: priority"))).toThrow(
			/visible sequence/,
		);
		expect(() =>
			parseTaskSchema(configured.replace("card_id_field: client_ref", "card_id_field: [client_ref]")),
		).toThrow(/ui.board.card_id_field/);
		expect(() => parseTaskSchema(configured.replace("pad: 3", "pad: 3, hidden: true"))).toThrow(/visible sequence/);
	});

	test("filters reject non-filterable types", () => {
		expect(getDefaultTaskSchema().ui.task_filters).toEqual([
			"status",
			"assignee",
			"labels",
			"type",
			"priority",
			"milestone",
		]);
		expect(() => parseTaskSchema(altered("task_filters: [status,", "task_filters: [title,"))).toThrow(
			/cannot be filtered/,
		);
		expect(() => parseTaskSchema(altered("task_filters: [status,", "task_filters: [missing,"))).toThrow(
			/Unknown field missing/,
		);
		expect(() => parseTaskSchema(altered("task_filters: [status,", "task_filters: [status, status,"))).toThrow(
			/must not repeat/,
		);
		expect(() => parseTaskSchema(altered("task_filters: [status,", "task_filters: [status, overdue,"))).toThrow(
			/Overdue requires a date field/,
		);
		// An older schema may still list exclude_status; the status filter's "is not" stands in for it.
		expect(
			parseTaskSchema(altered("task_filters: [status,", "task_filters: [status, exclude_status,")).ui.task_filters,
		).toContain("exclude_status");
	});

	test("keeps each view's own filter list next to the shared one and checks each under its own path", () => {
		const withViews = (task: string, list: string, statistics = "") =>
			getDefaultTaskSchemaText()
				.replace(
					"    card_fields: [type, priority, labels, created_date, updated_date, due_date, assignee]",
					"    card_fields: [type, priority, labels, created_date, updated_date, due_date, assignee]\n    filters: [assignee, type]",
				)
				.replace(
					"    columns: [id, title, status, priority, ordinal, labels, assignee, milestone, created_date]",
					`    columns: [id, title, status, priority, ordinal, labels, assignee, milestone, created_date]\n    filters: [${list}]`,
				)
				.replace("  task_filters: [status, assignee, labels, type, priority, milestone]\n", task)
				.concat(statistics);
		const both = parseTaskSchema(
			withViews("  task_filters: [status, assignee, labels, type, priority, milestone]\n", "status, assignee"),
		);
		expect(both.ui.task_filters).toEqual(["status", "assignee", "labels", "type", "priority", "milestone"]);
		expect(both.ui.board.filters).toEqual(["assignee", "type"]);
		expect(both.ui.task_list.filters).toEqual(["status", "assignee"]);
		expect(both.ui.statistics).toBeUndefined();

		const viewsOnly = parseTaskSchema(withViews("", "status, exclude_status", "  statistics:\n    filters: []\n"));
		expect(viewsOnly.ui.task_filters).toEqual([]);
		expect(viewsOnly.ui.task_list.filters).toEqual(["status", "exclude_status"]);
		expect(viewsOnly.ui.statistics?.filters).toEqual([]);

		expect(() => parseTaskSchema(withViews("", "status, missing"))).toThrow(
			/ui\.task_list\.filters: Unknown field missing/,
		);
		expect(() => parseTaskSchema(withViews("", "title"))).toThrow(
			/ui\.task_list\.filters: Field title \(text\) cannot be filtered/,
		);
		expect(() => parseTaskSchema(withViews("", "modified_files"))).toThrow(
			/ui\.task_list\.filters: Hidden field modified_files/,
		);
		expect(() => parseTaskSchema(withViews("", "overdue"))).toThrow(
			/ui\.task_list\.filters: Overdue requires a date field/,
		);
		const overdue = withViews("", "overdue").replace(
			"due_date: {type: date, core: true, label: Due}",
			"due_date: {type: date, core: true, label: Due, overdue_when: {status: [To Do]}}",
		);
		expect(parseTaskSchema(overdue).ui.task_list.filters).toEqual(["overdue"]);
	});

	test("translations require declared compatible sources", () => {
		const valid = `${getDefaultTaskSchemaText()}\n`;
		expect(parseTaskSchema(valid).sections.description?.kind).toBe("markdown");
		const translatedField = altered(
			"  title: {type: text, core: true, required: true, label: Title}",
			"  title: {type: text, core: true, required: true, label: Title}\n  title_ja: {type: text, label: Title (JA), lang: ja, translation_of: title}",
		);
		expect(parseTaskSchema(translatedField).fields.title_ja?.translation_of).toBe("title");
		expect(() => parseTaskSchema(translatedField.replace("title_ja: {type: text", "title_ja: {type: number"))).toThrow(
			/same type/,
		);
		expect(() =>
			parseTaskSchema(
				altered(
					"  description: {kind: markdown, title: Description}",
					"  description: {kind: markdown, title: Description, lang: ja, translation_of: missing}",
				),
			),
		).toThrow(/Expected another declared key/);
	});

	test("a nonempty users list has exactly one default", () => {
		expect(getDefaultTaskSchema().users).toEqual([]);
		expect(
			parseTaskSchema(altered("users: []", "users: [{handle: '@a', name: A, default: true}]")).users[0]?.handle,
		).toBe("@a");
		expect(() => parseTaskSchema(altered("users: []", "users: [{handle: '@a', name: A}]"))).toThrow(/Exactly one user/);
	});

	test("the task view header lists declared fields in groups", () => {
		const text = getDefaultTaskSchemaText();
		expect(parseTaskSchema(text).ui.task_detail.header).toEqual({
			fields: [
				["status", "priority"],
				["due_date", "assignee"],
			],
			parent_fields: ["status"],
		});
		const flat = parseTaskSchema(
			text.replace("fields: [[status, priority], [due_date, assignee]]", "fields: [status, assignee]"),
		);
		expect(flat.ui.task_detail.header?.fields).toEqual([["status", "assignee"]]);
		expect(() => parseTaskSchema(text.replace("[due_date, assignee]]", "[due_date, side]]"))).toThrow(
			/ui.task_detail.header.fields.1: Unknown field side/,
		);
		expect(() => parseTaskSchema(text.replace("[due_date, assignee]]", "[due_date, status]]"))).toThrow(
			/must not repeat across groups/,
		);
		expect(() => parseTaskSchema(text.replace("[due_date, assignee]]", "[title]]"))).toThrow(/title is always shown/);
		expect(() =>
			parseTaskSchema(
				text.replace("parent_fields: [status]", "parent_fields: [status]\n      reference_field: priority"),
			),
		).toThrow(/ui.task_detail.header.reference_field/);
		expect(() =>
			parseTaskSchema(text.replace("parent_fields: [status]", "parent_fields: [status]\n      badge: dot")),
		).toThrow(/ui.task_detail.header.badge: Unknown attribute/);
	});

	test("users may set initials and each view may choose how it shows users", () => {
		expect(
			parseTaskSchema(altered("users: []", "users: [{handle: '@a', name: Alex Morgan, initials: AxM, default: true}]"))
				.users[0]?.initials,
		).toBe("AxM");
		expect(() =>
			parseTaskSchema(altered("users: []", "users: [{handle: '@a', name: A, initials: ABCD, default: true}]")),
		).toThrow(/users.0.initials/);
		const configured = parseTaskSchema(
			altered("  task_list:\n", "  task_list:\n    user_display: initials\n").replace(
				"  board:\n",
				"  board:\n    user_display: name\n",
			),
		);
		expect(configured.ui.task_list.user_display).toBe("initials");
		expect(configured.ui.board.user_display).toBe("name");
		expect(getDefaultTaskSchema().ui.board.user_display).toBeUndefined();
		expect(() => parseTaskSchema(altered("  task_list:\n", "  task_list:\n    user_display: full\n"))).toThrow(
			/ui.task_list.user_display/,
		);
	});

	test("loader rejects moved config keys and old fields file", () => {
		const directory = projectFiles();
		expect(loadTaskSchema(directory).fields.title?.core).toBe(true);
		writeFileSync(join(directory, "config.yml"), "project_name: Example\nstatuses: [To Do]\n");
		expect(() => loadTaskSchema(directory)).toThrow(/Move this config.yml key/);
		writeFileSync(join(directory, "config.yml"), "project_name: Example\n");
		writeFileSync(join(directory, "fields.yml"), "fields: {}\n");
		expect(() => loadTaskSchema(directory)).toThrow(/Replace fields.yml/);
	});

	test("projects without task-schema.yml load the built-in schema", () => {
		const directory = projectFiles();
		rmSync(join(directory, "task-schema.yml"));
		const schema = loadTaskSchema(directory);
		expect(schema.fields.status?.values).toEqual(["To Do", "In Progress", "Done"]);
		expect(schema.fields.project?.values).toEqual([]);
	});

	test("stored task validation reports broken references", () => {
		const directory = projectFiles();
		mkdirSync(join(directory, "tasks"));
		writeFileSync(
			join(directory, "tasks", "task-1.md"),
			"---\nid: task-1\ntitle: First\nstatus: To Do\ncreated_date: '2026-10-24T12:00:00Z'\n---\n",
		);
		expect(validateTaskFiles(directory, getDefaultTaskSchema())).toEqual([]);
		writeFileSync(
			join(directory, "tasks", "task-1.md"),
			"---\nid: task-1\ntitle: First\nstatus: To Do\ncreated_date: '2026-10-24T12:00:00Z'\ndependencies: [task-404]\n---\n",
		);
		expect(validateTaskFiles(directory, getDefaultTaskSchema()).map((issue) => issue.message)).toContain(
			"Task task-404 does not exist",
		);
		writeFileSync(
			join(directory, "tasks", "task-1.md"),
			"---\nid: task-1\ntitle: First\nstatus: To Do\ncreated_date: '2026-10-24T12:00:00Z'\ndependencies: [task-2]\n---\n",
		);
		writeFileSync(
			join(directory, "tasks", "task-2.md"),
			"---\nid: task-2\ntitle: Second\nstatus: To Do\ncreated_date: '2026-10-24T12:00:00Z'\ndependencies: [task-1]\n---\n",
		);
		expect(validateTaskFiles(directory, getDefaultTaskSchema()).some((issue) => issue.message.includes("cycle"))).toBe(
			true,
		);
	});

	test("draft status is valid only for tasks stored as drafts", () => {
		const directory = projectFiles();
		mkdirSync(join(directory, "drafts"));
		mkdirSync(join(directory, "tasks"));
		const content = "---\nid: draft-1\ntitle: Draft\nstatus: Draft\ncreated_date: '2026-10-24T12:00:00Z'\n---\n";
		writeFileSync(join(directory, "drafts", "draft-1.md"), content);
		expect(validateTaskFiles(directory, getDefaultTaskSchema())).toEqual([]);
		writeFileSync(join(directory, "tasks", "task-1.md"), content.replace("draft-1", "task-1"));
		expect(validateTaskFiles(directory, getDefaultTaskSchema()).map((issue) => issue.message)).toContain(
			"Expected one of: To Do, In Progress, Done",
		);
	});
});
