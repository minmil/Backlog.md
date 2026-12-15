import { afterEach, describe, expect, it } from "bun:test";
import { readFile } from "node:fs/promises";
import { $ } from "bun";
import { Core } from "../core/backlog.ts";
import {
	appendMarkdown,
	checklistAdd,
	checklistCheck,
	checklistRemove,
	checklistUncheck,
	type LogEntry,
	logAppend,
	parseSections,
	serializeSections,
	setMarkdown,
} from "../markdown/sections.ts";
import { getDefaultTaskSchema } from "../schema/index.ts";
import { getTestCliPath } from "./test-cli.ts";
import {
	createUniqueTestDir,
	initializeFilesystemTestProject,
	safeCleanup,
	updateTestTaskSchema,
} from "./test-utils.ts";

function schema() {
	const result = structuredClone(getDefaultTaskSchema());
	result.users = [{ handle: "@alice", name: "Alice", default: true }];
	return result;
}

describe("schema section engine", () => {
	const createdDirectories: string[] = [];
	afterEach(async () => {
		for (const path of createdDirectories.splice(0)) await safeCleanup(path);
	});
	it("round-trips markdown, checklist and log with content outside markers unchanged", () => {
		const taskSchema = schema();
		const body = [
			"Intro with  spaces\n",
			"## Description\n\n<!-- SECTION:DESCRIPTION:BEGIN -->\n**Hello**\n<!-- SECTION:DESCRIPTION:END -->",
			"\n\nOther heading\n",
			"## Acceptance Criteria\n\n<!-- SECTION:ACCEPTANCE:BEGIN -->\n- [ ] #1 First\n- [x] #2 Second\n<!-- SECTION:ACCEPTANCE:END -->",
			"\n\n## Log\n\n<!-- SECTION:LOG:BEGIN -->\nauthor: @alice\ndate: 2026-10-23\ncreated: 2026-10-24T05:12:00.000Z\n---\nCalled client\n---\n<!-- SECTION:LOG:END -->\n",
		].join("");
		const parsed = parseSections(body, taskSchema);
		expect(parsed.sections.description).toBe("**Hello**");
		expect(parsed.sections.acceptance).toEqual([
			{ index: 1, text: "First", checked: false },
			{ index: 2, text: "Second", checked: true },
		]);
		expect(parsed.sections.log).toEqual([
			{
				author: "@alice",
				date: "2026-10-23",
				createdAt: "2026-10-24T05:12:00.000Z",
				body: "Called client",
			},
		]);
		expect(parsed.other).toBe("Intro with  spaces\n\n\nOther heading\n\n\n\n");
		expect(serializeSections(parsed, taskSchema)).toBe(body);
	});

	it("edits each kind and renumbers checklist items", () => {
		const taskSchema = schema();
		const parsed = parseSections("Preface  \n", taskSchema);
		setMarkdown(parsed, "description", "First", taskSchema);
		appendMarkdown(parsed, "description", "Second", taskSchema);
		checklistAdd(parsed, "acceptance", "One", taskSchema);
		checklistAdd(parsed, "acceptance", "Two", taskSchema);
		checklistAdd(parsed, "acceptance", "Three", taskSchema);
		checklistCheck(parsed, "acceptance", 3, taskSchema);
		checklistUncheck(parsed, "acceptance", 3, taskSchema);
		checklistRemove(parsed, "acceptance", 2, taskSchema);
		logAppend(
			parsed,
			"log",
			{ body: "Called client", date: "2026-10-23" },
			taskSchema,
			new Date("2026-10-24T05:12:00Z"),
		);
		const output = serializeSections(parsed, taskSchema);
		expect(output.startsWith("Preface  \n")).toBe(true);
		expect(output).toContain("First\n\nSecond");
		expect(output).toContain("- [ ] #1 One\n- [ ] #2 Three");
		expect(output).toContain("created: 2026-10-24T05:12:00.000Z");
		expect(parseSections(output, taskSchema).sections).toEqual(parsed.sections);
	});

	it("writes configured sections in schema order without changing outside text", () => {
		const taskSchema = schema();
		const body = [
			"Preamble  \n\n",
			"## Acceptance Criteria\n\n<!-- SECTION:ACCEPTANCE:BEGIN -->\n- [ ] #1 First\n<!-- SECTION:ACCEPTANCE:END -->",
			"\n\nUnconfigured note  \n\n",
			"## Description\n\n<!-- SECTION:DESCRIPTION:BEGIN -->\nDetails\n<!-- SECTION:DESCRIPTION:END -->",
			"\nTail\n",
		].join("");
		const parsed = parseSections(body, taskSchema);
		const output = serializeSections(parsed, taskSchema);
		expect(output.indexOf("<!-- SECTION:DESCRIPTION:BEGIN -->")).toBeLessThan(
			output.indexOf("<!-- SECTION:ACCEPTANCE:BEGIN -->"),
		);
		expect(parseSections(output, taskSchema).other).toBe(parsed.other);
		expect(parseSections(output, taskSchema).sections).toEqual(parsed.sections);
	});

	it("leaves section-looking markers inside fenced code in Other", () => {
		const taskSchema = schema();
		const body = [
			"~~~markdown\n",
			"<!-- SECTION:DESCRIPTION:BEGIN -->\n",
			"Example only\n",
			"<!-- SECTION:DESCRIPTION:END -->\n",
			"~~~\n",
		].join("");
		const parsed = parseSections(body, taskSchema);
		expect(parsed.sections.description).toBe("");
		expect(parsed.other).toBe(body);
		expect(serializeSections(parsed, taskSchema)).toBe(body);
	});

	it("rejects unknown authors and delimiter lines, and preserves removed sections as other", () => {
		const taskSchema = schema();
		const parsed = parseSections("", taskSchema);
		expect(() => logAppend(parsed, "log", { author: "@other", body: "Hi" }, taskSchema)).toThrow("Unknown log author");
		expect(() => logAppend(parsed, "log", { body: "Hi\n---\nBye" }, taskSchema)).toThrow("standalone");
		expect(() => logAppend(parsed, "log", { body: "Hi", date: "2026-02-31" }, taskSchema)).toThrow(
			"real calendar date",
		);
		expect(() => logAppend(parsed, "log", { body: "<!-- SECTION:LOG:END -->" }, taskSchema)).toThrow("marker line");
		expect(() => setMarkdown(parsed, "description", "<!-- SECTION:DESCRIPTION:END -->", taskSchema)).toThrow(
			"marker line",
		);
		expect(() => checklistAdd(parsed, "acceptance", "two\nlines", taskSchema)).toThrow("one nonempty line");
		expect(() => checklistCheck(parsed, "acceptance", 1, taskSchema)).toThrow("no item #1");
		setMarkdown(parsed, "description", "Text", taskSchema);
		const body = serializeSections(parsed, taskSchema);
		delete taskSchema.sections.description;
		const reloaded = parseSections(body, taskSchema);
		expect(reloaded.other).toBe(body);
		expect(serializeSections(reloaded, taskSchema)).toBe(body);
	});

	it("persists generic sections through core create and edit without changing other text", async () => {
		const path = createUniqueTestDir("schema-sections-core");
		createdDirectories.push(path);
		const core = new Core(path);
		await initializeFilesystemTestProject(core, "Sections");
		await updateTestTaskSchema(core.filesystem, (value) => {
			value.users = [{ handle: "@alice", name: "Alice", default: true }];
		});
		const created = await core.createTaskFromInput(
			{
				title: "Generic sections",
				rawContent: "Owner note with  spaces",
				sections: { description: "Initial description" },
			},
			false,
		);
		const updated = await core.updateTaskFromInput(
			created.task.id,
			{
				appendSections: { description: ["Second paragraph"] },
				addSectionItems: { acceptance: ["Confirm result"] },
				appendLog: { body: "Discussed with client", date: "2026-10-23" },
			},
			false,
		);
		if (!updated.filePath) throw new Error("Updated task has no file path");
		const content = await readFile(updated.filePath, "utf8");
		expect(content).toContain("Owner note with  spaces");
		expect(content).toContain("<!-- SECTION:DESCRIPTION:BEGIN -->");
		expect(content).toContain("Initial description\n\nSecond paragraph");
		expect(content).toContain("- [ ] #1 Confirm result");
		expect(content).toContain("author: @alice");
		const reloaded = await core.filesystem.loadTask(created.task.id);
		expect(reloaded?.sections?.description).toBe("Initial description\n\nSecond paragraph");
		expect(reloaded?.other).toContain("Owner note with  spaces");
		expect(reloaded?.updatedDate).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00Z$/);
	});

	it("accepts generic CLI section edits and appends log entries", async () => {
		const path = createUniqueTestDir("schema-sections-cli");
		createdDirectories.push(path);
		const core = new Core(path);
		await initializeFilesystemTestProject(core, "Sections CLI");
		await updateTestTaskSchema(core.filesystem, (value) => {
			value.users = [{ handle: "@alice", name: "Alice", default: true }];
		});
		const cli = getTestCliPath();
		const created =
			await $`bun ${cli} task create "CLI sections" --section description=Hello --add-item acceptance=Ready`
				.cwd(path)
				.quiet();
		expect(created.exitCode).toBe(0);
		const edited =
			await $`bun ${cli} task edit TASK-1 --append-section description=More --check acceptance:1 --comment "Called client"`
				.cwd(path)
				.quiet();
		expect(edited.exitCode).toBe(0);
		const logged = await $`bun ${cli} task log TASK-1 "Approved by client" --date 2026-10-23`.cwd(path).quiet();
		expect(logged.exitCode).toBe(0);
		const task = await core.filesystem.loadTask("TASK-1");
		expect(task?.sections?.description).toBe("Hello\n\nMore");
		expect(task?.sections?.acceptance).toEqual([{ index: 1, text: "Ready", checked: true }]);
		expect(task?.sections?.log).toMatchObject([
			{ author: "@alice", body: "Called client" },
			{ author: "@alice", body: "Approved by client", date: "2026-10-23" },
		]);
	});

	it("groups tracked field changes in History and leaves Updates for people", async () => {
		const path = createUniqueTestDir("schema-sections-tracked");
		createdDirectories.push(path);
		const core = new Core(path);
		await initializeFilesystemTestProject(core, "Tracked fields");
		await updateTestTaskSchema(core.filesystem, (value) => {
			value.users = [{ handle: "@alice", name: "Alice", default: true }];
			value.fields.side = { type: "enum", values: ["Client", "Us"], label: "Side", track_changes: true };
		});
		const created = await core.createTaskFromInput({ title: "Tracked task" }, false);
		await core.updateTaskFromInput(created.task.id, { schemaFields: { side: "Client" } }, false);
		await core.updateTaskFromInput(created.task.id, { schemaFields: { side: "Client" } }, false);
		let reloaded = await core.filesystem.loadTask(created.task.id);
		expect(reloaded?.sections?.history).toMatchObject([
			{ event: "created", body: "Task created" },
			{ event: "updated", body: "Side: ∅ → Client" },
		]);
		const history = reloaded?.sections?.history;
		if (!Array.isArray(history)) throw new Error("Missing task history");
		expect((history as LogEntry[])[1]?.createdAt).toBe(reloaded?.updatedDate);
		expect(reloaded?.sections?.log).toEqual([]);
		await updateTestTaskSchema(core.filesystem, (value) => {
			delete value.sections.history;
		});
		await core.updateTaskFromInput(created.task.id, { schemaFields: { side: "Us" } }, false);
		reloaded = await core.filesystem.loadTask(created.task.id);
		expect(reloaded?.fieldValues?.side).toBe("Us");
		expect(reloaded?.other).toContain("Side: ∅ → Client");
	});

	it("records the changed checklist item in History", async () => {
		const path = createUniqueTestDir("schema-sections-checklist-history");
		createdDirectories.push(path);
		const core = new Core(path);
		await initializeFilesystemTestProject(core, "Checklist history");
		await updateTestTaskSchema(core.filesystem, (schema) => {
			if (schema.sections.acceptance) schema.sections.acceptance.track_changes = true;
		});
		const created = await core.createTaskFromInput({ title: "Checklist task" }, false);
		await core.updateTaskFromInput(created.task.id, { addSectionItems: { acceptance: ["Ready for release"] } }, false);
		await core.updateTaskFromInput(created.task.id, { checkSectionItems: { acceptance: [1] } }, false);
		const reloaded = await core.filesystem.loadTask(created.task.id);
		const history = reloaded?.sections?.history;
		if (!Array.isArray(history)) throw new Error("Missing task history");
		expect(history.at(-1)).toMatchObject({
			event: "updated",
			body: 'Acceptance Criteria: "Ready for release": unchecked → checked',
		});
	});

	it("omits History events for untracked field and checklist edits", async () => {
		const path = createUniqueTestDir("schema-sections-untracked-history");
		createdDirectories.push(path);
		const core = new Core(path);
		await initializeFilesystemTestProject(core, "Untracked history");
		const created = await core.createTaskFromInput({ title: "Untracked task" }, false);
		await core.updateTaskFromInput(created.task.id, { addSectionItems: { acceptance: ["Ready"] } }, false);
		await core.updateTaskFromInput(created.task.id, { checkSectionItems: { acceptance: [1] } }, false);
		await core.updateTaskFromInput(created.task.id, { schemaFields: { status: "In Progress" } }, false);
		const reloaded = await core.filesystem.loadTask(created.task.id);
		expect(reloaded?.sections?.history).toMatchObject([{ event: "created", body: "Task created" }]);
		expect(reloaded?.sections?.acceptance).toMatchObject([{ checked: true }]);
	});

	it("keeps only the net tracked change from one editing group", async () => {
		const path = createUniqueTestDir("schema-sections-net-history");
		createdDirectories.push(path);
		const core = new Core(path);
		await initializeFilesystemTestProject(core, "Net history");
		await updateTestTaskSchema(core.filesystem, (schema) => {
			if (schema.sections.acceptance) schema.sections.acceptance.track_changes = true;
			schema.fields.side = { type: "enum", values: ["Client", "Us"], label: "Side", track_changes: true };
		});
		const created = await core.createTaskFromInput({ title: "Net task" }, false);
		await core.updateTaskFromInput(created.task.id, { addSectionItems: { acceptance: ["Ready"] } }, false);
		const before = await core.filesystem.loadTask(created.task.id);
		const baselineCount = (before?.sections?.history as LogEntry[] | undefined)?.length ?? 0;
		await core.updateTaskFromInput(
			created.task.id,
			{ checkSectionItems: { acceptance: [1] }, schemaFields: { side: "Client" }, historyGroup: "test-session" },
			false,
		);
		await core.updateTaskFromInput(
			created.task.id,
			{ uncheckSectionItems: { acceptance: [1] }, schemaFields: { side: "Us" }, historyGroup: "test-session" },
			false,
		);
		const reloaded = await core.filesystem.loadTask(created.task.id);
		const history = reloaded?.sections?.history as LogEntry[];
		expect(history).toHaveLength(baselineCount + 1);
		expect(history.at(-1)?.body).toBe("Side: ∅ → Us");
		expect(reloaded?.sections?.acceptance).toMatchObject([{ checked: false }]);
	});

	it("records tracked fields on create with the acting user", async () => {
		const path = createUniqueTestDir("schema-sections-create-tracked");
		createdDirectories.push(path);
		const core = new Core(path);
		await initializeFilesystemTestProject(core, "Tracked creation");
		await updateTestTaskSchema(core.filesystem, (value) => {
			value.users = [
				{ handle: "@alice", name: "Alice", default: true },
				{ handle: "@max", name: "Max" },
			];
			value.fields.side = { type: "enum", values: ["Client", "Us"], label: "Side", track_changes: true };
		});
		const created = await core.createTaskFromInput(
			{ title: "Tracked task", fieldValues: { side: "Client" }, actingUser: "@max" },
			false,
		);
		const reloaded = await core.filesystem.loadTask(created.task.id);
		expect(reloaded?.sections?.history).toMatchObject([{ event: "created", author: "@max", body: "Side: ∅ → Client" }]);
	});
});
