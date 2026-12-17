import { describe, expect, it } from "bun:test";
import { milestoneCanonicalizer } from "../core/milestones.ts";
import { getDefaultTaskSchema } from "../schema/default-schema.ts";
import { FieldRegistry } from "../schema/field-registry.ts";
import type { TaskSchema } from "../schema/types.ts";
import type { Milestone, Task } from "../types/index.ts";
import {
	DUE,
	filterChoices,
	filterKeys,
	filterParamNames,
	NO_VALUE,
	readTaskFilters,
	type TaskFilter,
	taskMatchesFilters,
	writeTaskFilters,
} from "../utils/task-filters.ts";

const schema = (change: (schema: TaskSchema) => void = () => {}): TaskSchema => {
	const next = structuredClone(getDefaultTaskSchema());
	change(next);
	return next;
};

const task = (id: string, fields: Partial<Task>): Task =>
	({
		id,
		title: id,
		status: "To Do",
		assignee: [],
		labels: [],
		dependencies: [],
		createdDate: "2026-01-01",
		...fields,
	}) as Task;

const TASKS = [
	task("TASK-1", { assignee: ["@alice"], labels: ["bug", "ui"], milestone: "m-1", priority: "high" }),
	task("TASK-2", { assignee: [], labels: ["docs"], milestone: "Old release", status: "Done" }),
	task("TASK-3", { assignee: ["@bob"], labels: [], status: "In Progress" }),
	task("TASK-4", { assignee: ["@alice", "@bob"], labels: ["Bug"], milestone: "M-1" }),
];
const ACTIVE: Milestone[] = [{ id: "m-1", title: "Next release", description: "", rawContent: "" }];
const ARCHIVED: Milestone[] = [{ id: "m-2", title: "Old release", description: "", rawContent: "" }];

const matching = (filters: TaskFilter[], on: TaskSchema = schema()) => {
	const registry = new FieldRegistry(on);
	const canonical = milestoneCanonicalizer(ACTIVE, ARCHIVED);
	return TASKS.filter((item) => taskMatchesFilters(registry, item, filters, canonical)).map((item) => item.id);
};

describe("task filters", () => {
	it("reads is and is not from repeated parameters, spelled as the field's values", () => {
		const params = new URLSearchParams("status=to%20do&status=Done&not.priority=HIGH&assignee=@alice&view=compact");
		expect(readTaskFilters(params, schema(), "task_list")).toEqual([
			{ key: "status", not: false, values: ["To Do", "Done"] },
			{ key: "assignee", not: false, values: ["@alice"] },
			{ key: "priority", not: true, values: ["high"] },
		]);
	});

	it("reads the parameters earlier versions wrote", () => {
		const params = new URLSearchParams(
			"status=To%20Do,In%20Progress&excludeStatus=done&excludeStatuses=In%20Progress&label=bug,ui&assignee=__unassigned__",
		);
		expect(readTaskFilters(params, schema(), "task_list")).toEqual([
			{ key: "status", not: false, values: ["To Do", "In Progress"] },
			{ key: "status", not: true, values: ["Done", "In Progress"] },
			{ key: "assignee", not: false, values: [NO_VALUE] },
			{ key: "labels", not: false, values: ["bug", "ui"] },
		]);
	});

	it("drops a value the field does not declare and keeps a declared value that holds a comma", () => {
		const withComma = schema((next) => {
			if (next.fields.type) next.fields.type.values = ["bug", "docs, guides"];
		});
		const params = new URLSearchParams("priority=urgent&type=docs,%20guides");
		expect(readTaskFilters(params, withComma, "board")).toEqual([
			{ key: "type", not: false, values: ["docs, guides"] },
		]);
	});

	it("offers the declared values, or else the values on the tasks", () => {
		const registry = new FieldRegistry(schema());
		expect(filterChoices(registry, TASKS, "priority")).toEqual(["high", "medium", "low"]);
		expect(filterChoices(registry, TASKS, "labels")).toEqual(["bug", "docs", "ui"]);
		expect(filterChoices(registry, TASKS, "assignee")).toEqual(["@alice", "@bob"]);
	});

	it("writes each value as its own parameter and leaves other parameters alone", () => {
		const params = new URLSearchParams("excludeStatus=Done&label=bug&view=compact&status=To%20Do");
		const written = writeTaskFilters(params, schema(), "task_list", [
			{ key: "status", not: true, values: ["Done", "In Progress"] },
			{ key: "milestone", not: false, values: ["m-1", NO_VALUE] },
		]);
		expect(written.toString()).toBe(
			"view=compact&not.status=Done&not.status=In+Progress&milestone=m-1&milestone=__none",
		);
		expect(readTaskFilters(written, schema(), "task_list")).toEqual([
			{ key: "status", not: true, values: ["Done", "In Progress"] },
			{ key: "milestone", not: false, values: ["m-1", NO_VALUE] },
		]);
	});

	it("offers every visible field with values to pick by default, in schema order, and leaves status off the board", () => {
		const fields = ["assignee", "reporter", "labels", "milestone", "priority", "type"];
		expect(filterKeys(schema(), "task_list")).toEqual(["status", ...fields]);
		expect(filterKeys(schema(), "statistics")).toEqual(["status", ...fields]);
		expect(filterKeys(schema(), "board")).toEqual(fields);
		const more = schema((next) => {
			next.fields.reporter = { ...next.fields.reporter, hidden: true } as TaskSchema["fields"][string];
			next.fields.client_facing = { type: "bool", label: "Client facing" };
			next.fields.estimate = { type: "number", label: "Estimate" };
			next.fields.links = { type: "string-list", label: "Links" };
			if (next.fields.due_date) next.fields.due_date.overdue_when = { status: ["To Do"] };
		});
		expect(filterKeys(more, "board")).toEqual(["assignee", "labels", "milestone", "priority", "type", "client_facing"]);
	});

	it("filters a field named like a page parameter under field.<key>, leaving the page parameter alone", () => {
		const withLang = schema((next) => {
			next.fields.lang = { type: "enum", label: "Language", values: ["en", "fr"] };
		});
		expect(filterKeys(withLang, "board")).toContain("lang");
		expect(filterParamNames(withLang, "board")).toContain("field.lang");
		expect(filterParamNames(withLang, "board")).not.toContain("lang");
		expect(readTaskFilters(new URLSearchParams("lang=fr"), withLang, "board")).toEqual([]);
		const written = writeTaskFilters(new URLSearchParams("lang=ja"), withLang, "board", [
			{ key: "lang", not: false, values: ["fr"] },
			{ key: "lang", not: true, values: ["en"] },
		]);
		expect(written.toString()).toBe("lang=ja&field.lang=fr&not.lang=en");
		expect(readTaskFilters(written, withLang, "board")).toEqual([
			{ key: "lang", not: false, values: ["fr"] },
			{ key: "lang", not: true, values: ["en"] },
		]);
	});

	it("treats exclude_status as the status filter and reads the deadline only when a date has an overdue rule", () => {
		const overdue = schema((next) => {
			next.ui.task_filters = ["exclude_status", "overdue"];
			if (next.fields.due_date) next.fields.due_date.overdue_when = { status: ["To Do"] };
		});
		expect(filterKeys(overdue, "board")).toEqual(["status"]);
		expect(filterParamNames(overdue, "board")).toEqual([
			"status",
			"not.status",
			"excludeStatus",
			"excludeStatuses",
			"due",
			"overdue",
		]);
		expect(readTaskFilters(new URLSearchParams("due=soon"), overdue, "board")).toEqual([
			{ key: DUE, not: false, values: ["soon"] },
		]);
		expect(readTaskFilters(new URLSearchParams("overdue=1"), overdue, "statistics")).toEqual([
			{ key: DUE, not: false, values: ["overdue"] },
		]);
		expect(readTaskFilters(new URLSearchParams("due=later"), overdue, "board")).toEqual([]);
		expect(readTaskFilters(new URLSearchParams("due=overdue"), schema(), "task_list")).toEqual([]);
		const written = writeTaskFilters(new URLSearchParams("overdue=1&lang=ja"), overdue, "task_list", [
			{ key: DUE, not: false, values: ["soon"] },
		]);
		expect(written.toString()).toBe("lang=ja&due=soon");
	});

	it("keeps past dates under their overdue rule for Overdue, and adds the next seven days for Due soon", () => {
		const day = (offset: number) => {
			const date = new Date();
			date.setDate(date.getDate() + offset);
			return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
		};
		const withRule = schema((next) => {
			if (next.fields.due_date) next.fields.due_date.overdue_when = { status: ["To Do", "In Progress"] };
		});
		const registry = new FieldRegistry(withRule);
		const dated = [
			task("PAST", { dueDate: day(-3) }),
			task("TODAY", { dueDate: day(0) }),
			task("WEEK", { dueDate: day(7), status: "In Progress" }),
			task("LATER", { dueDate: day(8) }),
			task("CLOSED", { dueDate: day(-3), status: "Done" }),
			task("UNDATED", {}),
		];
		const due = (deadline: string) =>
			dated
				.filter((item) => taskMatchesFilters(registry, item, [{ key: DUE, not: false, values: [deadline] }]))
				.map((item) => item.id);
		expect(due("overdue")).toEqual(["PAST"]);
		expect(due("soon")).toEqual(["PAST", "TODAY", "WEEK"]);
	});

	it("gives each view its own list, or else the shared one, and writes only the view's parameters", () => {
		const perView = schema((next) => {
			next.ui.task_filters = ["assignee"];
			next.ui.board.filters = ["labels"];
			next.ui.task_list.filters = ["status", "assignee"];
		});
		expect(filterKeys(perView, "board")).toEqual(["labels"]);
		expect(filterKeys(perView, "task_list")).toEqual(["status", "assignee"]);
		expect(filterKeys(perView, "statistics")).toEqual(["assignee"]);
		expect(filterParamNames(perView)).toEqual([
			"labels",
			"label",
			"not.labels",
			"status",
			"not.status",
			"excludeStatus",
			"excludeStatuses",
			"assignee",
			"not.assignee",
		]);
		const params = new URLSearchParams("status=Done&labels=bug&assignee=@bob");
		expect(readTaskFilters(params, perView, "board")).toEqual([{ key: "labels", not: false, values: ["bug"] }]);
		expect(writeTaskFilters(params, perView, "board", []).toString()).toBe("status=Done&assignee=%40bob");
		expect(writeTaskFilters(params, perView, "task_list", []).toString()).toBe("labels=bug");
	});

	it("matches a task holding any of the values, or none of them for is not", () => {
		expect(matching([{ key: "labels", not: false, values: ["bug", "docs"] }])).toEqual(["TASK-1", "TASK-2", "TASK-4"]);
		expect(matching([{ key: "labels", not: true, values: ["bug"] }])).toEqual(["TASK-2", "TASK-3"]);
		expect(matching([{ key: "assignee", not: false, values: ["@bob"] }])).toEqual(["TASK-3", "TASK-4"]);
		expect(matching([{ key: "status", not: true, values: ["Done", "In Progress"] }])).toEqual(["TASK-1", "TASK-4"]);
	});

	it("matches an empty field through the no-value entry, alone or with other values", () => {
		expect(matching([{ key: "assignee", not: false, values: [NO_VALUE] }])).toEqual(["TASK-2"]);
		expect(matching([{ key: "assignee", not: false, values: [NO_VALUE, "@bob"] }])).toEqual([
			"TASK-2",
			"TASK-3",
			"TASK-4",
		]);
		expect(matching([{ key: "assignee", not: true, values: [NO_VALUE] }])).toEqual(["TASK-1", "TASK-3", "TASK-4"]);
		expect(matching([{ key: "milestone", not: false, values: [NO_VALUE] }])).toEqual(["TASK-3"]);
	});

	it("matches a milestone however the task names it, archived ones included", () => {
		expect(matching([{ key: "milestone", not: false, values: ["m-1"] }])).toEqual(["TASK-1", "TASK-4"]);
		expect(matching([{ key: "milestone", not: false, values: ["m-2"] }])).toEqual(["TASK-2"]);
		expect(matching([{ key: "milestone", not: true, values: ["m-2", NO_VALUE] }])).toEqual(["TASK-1", "TASK-4"]);
	});

	it("requires every filter and ignores one on a field the schema no longer has", () => {
		const filters: TaskFilter[] = [
			{ key: "assignee", not: false, values: ["@alice"] },
			{ key: "priority", not: true, values: ["high"] },
			{ key: "removed_field", not: false, values: ["x"] },
		];
		expect(matching(filters)).toEqual(["TASK-4"]);
	});
});
