import { describe, expect, it } from "bun:test";
import type { Task } from "../../types";
import {
	adjacentSiblingSlot,
	buildHierarchyRows,
	countSubtaskProgress,
	flatHierarchyRows,
	placeInColumnOrder,
	resolveSiblingSlot,
	subtreeRange,
	visibleHierarchyRows,
} from "./task-hierarchy";

const task = (id: string, overrides: Partial<Task> = {}): Task => ({
	id,
	title: id,
	status: "To Do",
	assignee: [],
	labels: [],
	dependencies: [],
	createdDate: "2026-01-01",
	...overrides,
});

const shape = (rows: ReturnType<typeof buildHierarchyRows>) =>
	rows.map((row) => `${"  ".repeat(row.depth)}${row.task.id}${row.context ? " (context)" : ""}`);

describe("buildHierarchyRows", () => {
	it("puts each subtask under its parent and keeps the given order otherwise", () => {
		const rows = buildHierarchyRows([
			task("T-2"),
			task("T-1.2", { parentTaskId: "T-1" }),
			task("T-1"),
			task("T-1.1", { parentTaskId: "T-1" }),
			task("T-3"),
		]);
		expect(shape(rows)).toEqual(["T-2", "T-1", "  T-1.2", "  T-1.1", "T-3"]);
		expect(rows.find((row) => row.task.id === "T-1")?.childIds).toEqual(["T-1.2", "T-1.1"]);
		expect(rows.find((row) => row.task.id === "T-1.1")?.parentId).toBe("T-1");
	});

	it("nests any depth and sorts top-level rows and siblings with the comparator", () => {
		const byTitle = (a: Task, b: Task) => a.title.localeCompare(b.title);
		const rows = buildHierarchyRows(
			[
				task("T-1", { title: "b" }),
				task("T-1.1", { title: "z", parentTaskId: "T-1" }),
				task("T-1.2", { title: "a", parentTaskId: "T-1" }),
				task("T-1.2.1", { title: "m", parentTaskId: "T-1.2" }),
				task("T-2", { title: "a" }),
			],
			{ compare: byTitle },
		);
		expect(shape(rows)).toEqual(["T-2", "T-1", "  T-1.2", "    T-1.2.1", "  T-1.1"]);
	});

	it("keeps a subtask at the top level when its parent is not shown", () => {
		expect(shape(buildHierarchyRows([task("T-1.1", { parentTaskId: "T-1" }), task("T-2")]))).toEqual(["T-1.1", "T-2"]);
	});

	it("adds missing ancestors from the full list as context rows", () => {
		const all = [
			task("T-1"),
			task("T-1.1", { parentTaskId: "T-1" }),
			task("T-1.1.1", { parentTaskId: "T-1.1" }),
			task("T-2"),
		];
		const rows = buildHierarchyRows([all[2] as Task, all[3] as Task], { ancestors: all });
		expect(shape(rows)).toEqual(["T-2", "T-1 (context)", "  T-1.1 (context)", "    T-1.1.1"]);
	});

	it("matches parent IDs whatever their spelling", () => {
		expect(shape(buildHierarchyRows([task("T-1"), task("T-1.1", { parentTaskId: "t-01" })]))).toEqual([
			"T-1",
			"  T-1.1",
		]);
	});

	it("never hides tasks caught in a parent loop", () => {
		const rows = buildHierarchyRows([
			task("T-1", { parentTaskId: "T-2" }),
			task("T-2", { parentTaskId: "T-1" }),
			task("T-3"),
		]);
		expect(rows.map((row) => row.task.id).sort()).toEqual(["T-1", "T-2", "T-3"]);
	});
});

describe("visibleHierarchyRows", () => {
	const rows = buildHierarchyRows([
		task("T-1"),
		task("T-1.1", { parentTaskId: "T-1" }),
		task("T-1.1.1", { parentTaskId: "T-1.1" }),
		task("T-2"),
	]);

	it("hides everything under a folded parent", () => {
		expect(visibleHierarchyRows(rows, () => false).map((row) => row.task.id)).toEqual(["T-1", "T-2"]);
		expect(visibleHierarchyRows(rows, () => true).map((row) => row.task.id)).toEqual([
			"T-1",
			"T-1.1",
			"T-1.1.1",
			"T-2",
		]);
	});

	it("keeps a nested parent folded inside an open one", () => {
		expect(visibleHierarchyRows(rows, (row) => row.task.id === "T-1").map((row) => row.task.id)).toEqual([
			"T-1",
			"T-1.1",
			"T-2",
		]);
	});
});

describe("subtreeRange", () => {
	it("covers a task and every row nested under it", () => {
		const rows = buildHierarchyRows([task("T-1"), task("T-1.1", { parentTaskId: "T-1" }), task("T-2")]);
		expect(subtreeRange(rows, "T-1")).toEqual({ start: 0, end: 2 });
		expect(subtreeRange(rows, "T-9")).toBeNull();
	});
});

describe("countSubtaskProgress", () => {
	it("counts direct subtasks in the configured final status", () => {
		const progress = countSubtaskProgress(
			[
				task("T-1"),
				task("T-1.1", { parentTaskId: "T-1", status: "Closed" }),
				task("T-1.2", { parentTaskId: "T-1", status: "Done" }),
			],
			["Open", "Done", "Closed"],
		);
		expect(progress.get("T-1")).toEqual({ completed: 1, total: 2 });
		expect(progress.has("T-1.1")).toBe(false);
	});
});

describe("column placement", () => {
	// Saved column order: the parent's subtasks are not next to it.
	const column = [
		task("T-1.1", { parentTaskId: "T-1" }),
		task("T-5"),
		task("T-1"),
		task("T-1.2", { parentTaskId: "T-1" }),
		task("T-6"),
	];
	const columnIds = column.map((item) => item.id);
	const grouped = buildHierarchyRows(column);

	it("lays the parent group out where the parent sits", () => {
		expect(shape(grouped)).toEqual(["T-5", "T-1", "  T-1.1", "  T-1.2", "T-6"]);
	});

	it("moves a parent by moving only the parent in the saved order", () => {
		// Drop the T-1 group at the top of the column.
		const slot = resolveSiblingSlot(grouped, "T-1", null, 0);
		expect(slot).toEqual({ before: "T-5" });
		const order = placeInColumnOrder(columnIds, "T-1", slot);
		expect(order).toEqual(["T-1.1", "T-1", "T-5", "T-1.2", "T-6"]);
		expect(shape(buildHierarchyRows(order.map((id) => column.find((item) => item.id === id) as Task)))).toEqual([
			"T-1",
			"  T-1.1",
			"  T-1.2",
			"T-5",
			"T-6",
		]);
	});

	it("keeps a dragged subtask among its siblings wherever it is dropped", () => {
		// Dropped below T-6, the last row: it becomes the last subtask of T-1.
		expect(resolveSiblingSlot(grouped, "T-1.1", "T-1", 5)).toEqual({ after: "T-1.2" });
		// Dropped above everything: it becomes the first subtask.
		expect(resolveSiblingSlot(grouped, "T-1.2", "T-1", 0)).toEqual({ before: "T-1.1" });
		const order = placeInColumnOrder(columnIds, "T-1.1", { after: "T-1.2" });
		expect(shape(buildHierarchyRows(order.map((id) => column.find((item) => item.id === id) as Task)))).toEqual([
			"T-5",
			"T-1",
			"  T-1.2",
			"  T-1.1",
			"T-6",
		]);
	});

	it("places a top-level drop inside a group after that group", () => {
		// Between T-1.1 and T-1.2.
		expect(resolveSiblingSlot(grouped, "T-6", null, 3)).toEqual({ after: "T-1" });
	});

	it("places a card from another column at its slot", () => {
		const incoming = "T-9";
		expect(resolveSiblingSlot(grouped, incoming, null, 1)).toEqual({ before: "T-1" });
		expect(placeInColumnOrder(columnIds, incoming, { before: "T-1" })).toEqual([
			"T-1.1",
			"T-5",
			"T-9",
			"T-1",
			"T-1.2",
			"T-6",
		]);
		// A subtask whose parent is in the column with no siblings left appends.
		expect(placeInColumnOrder(columnIds, incoming, null)).toEqual([...columnIds, incoming]);
	});

	it("matches today's flat placement in Flat mode", () => {
		const flat = flatHierarchyRows(column);
		expect(resolveSiblingSlot(flat, "T-6", null, 1)).toEqual({ before: "T-5" });
		expect(placeInColumnOrder(columnIds, "T-6", { before: "T-5" })).toEqual(["T-1.1", "T-6", "T-5", "T-1", "T-1.2"]);
		expect(resolveSiblingSlot(flat, "T-5", null, 5)).toEqual({ after: "T-6" });
	});

	it("steps one sibling up or down for keyboard moves", () => {
		expect(adjacentSiblingSlot(grouped, "T-1.2", "up")).toEqual({ before: "T-1.1" });
		expect(adjacentSiblingSlot(grouped, "T-1.1", "down")).toEqual({ after: "T-1.2" });
		expect(adjacentSiblingSlot(grouped, "T-1.1", "up")).toBeNull();
		expect(adjacentSiblingSlot(grouped, "T-5", "down")).toEqual({ before: "T-6" });
		expect(adjacentSiblingSlot(grouped, "T-6", "down")).toBeNull();
	});
});
