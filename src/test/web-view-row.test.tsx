import { afterEach, describe, expect, it } from "bun:test";
import { JSDOM } from "jsdom";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { getDefaultTaskSchema } from "../schema/default-schema.ts";
import type { Task } from "../types/index.ts";
import BoardPage from "../web/components/BoardPage.tsx";
import { SchemaProvider } from "../web/components/schema/SchemaProvider.tsx";
import TaskList from "../web/components/TaskList.tsx";
import { apiClient } from "../web/lib/api.ts";

const task = (id: string, overrides: Partial<Task> = {}): Task => ({
	id,
	title: `Card ${id}`,
	status: "To Do",
	assignee: [],
	labels: [],
	dependencies: [],
	createdDate: "2026-01-01",
	...overrides,
});

const TASKS = [
	task("TASK-1"),
	task("TASK-1.1", { parentTaskId: "TASK-1", status: "Done" }),
	task("TASK-2", { status: "Done", milestone: "M1" }),
];

let root: Root | null = null;
const originalSearch = apiClient.search.bind(apiClient);
afterEach(async () => {
	await act(async () => root?.unmount());
	root = null;
	apiClient.search = originalSearch;
});

const mount = async (element: React.ReactElement): Promise<HTMLElement> => {
	const dom = new JSDOM("<!doctype html><html><body><div id='root'></div></body></html>", { url: "http://localhost/" });
	(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
	globalThis.window = dom.window as unknown as Window & typeof globalThis;
	globalThis.document = dom.window.document;
	globalThis.navigator = dom.window.navigator as unknown as Navigator;
	globalThis.localStorage = dom.window.localStorage as unknown as Storage;
	const container = document.getElementById("root") as HTMLElement;
	root = createRoot(container);
	await act(async () => root?.render(element));
	return container;
};

/** The row's two sides: the left text, and the name of each control on the right, in order. */
const rowParts = (container: HTMLElement, label: string) => {
	const row = container.querySelector(`[role="toolbar"][aria-label="${label}"]`) as HTMLElement;
	expect(row).toBeTruthy();
	const [left, right] = Array.from(row.children) as HTMLElement[];
	return {
		left: left?.textContent,
		right: Array.from(right?.children ?? []).map((control) => control.getAttribute("aria-label") ?? control.textContent),
	};
};

const click = async (container: HTMLElement, text: string) => {
	const target = Array.from(container.querySelectorAll("button")).find((button) => button.textContent === text);
	expect(target).toBeTruthy();
	await act(async () => target?.click());
};

describe("view row", () => {
	const renderList = (url: string) =>
		mount(
			<MemoryRouter initialEntries={[url]}>
				<SchemaProvider initialSchema={getDefaultTaskSchema()}>
					<TaskList tasks={TASKS} availableStatuses={["To Do", "Done"]} availableLabels={[]} availableMilestones={["M1"]} milestoneEntities={[]} archivedMilestones={[]} onEditTask={() => {}} />
				</SchemaProvider>
			</MemoryRouter>,
		);

	it("puts the count left and Clean Up, Fold all and Grouped / Flat right on All Tasks, with Fold all gone in Flat", async () => {
		apiClient.search = (async () => TASKS.filter((item) => item.status === "Done").map((item) => ({ type: "task" as const, task: item, score: 1 }))) as typeof apiClient.search;
		const container = await renderList("/tasks?status=Done");
		await act(async () => {});
		expect(rowParts(container, "Task list view controls")).toEqual({ left: "Showing 2 of 3 tasks", right: ["Clean Up", "Fold all", "Subtask layout"] });

		await click(container, "Flat");
		expect(rowParts(container, "Task list view controls").right).toEqual(["Clean Up", "Subtask layout"]);
		expect(container.textContent).not.toContain("Fold all");
	});

	it("puts the count left and the lane switch then Grouped / Flat right on the board, with the selection bar below", async () => {
		const container = await mount(
			<MemoryRouter initialEntries={["/board"]}>
				<SchemaProvider initialSchema={getDefaultTaskSchema()}>
					<BoardPage tasks={TASKS} statuses={["To Do", "Done"]} milestones={["M1"]} availableLabels={[]} milestoneEntities={[]} archivedMilestones={[]} isLoading={false} onEditTask={() => {}} />
				</SchemaProvider>
			</MemoryRouter>,
		);
		expect(rowParts(container, "Board view controls")).toEqual({ left: "Showing 3 of 3 tasks", right: ["Board grouping", "Subtask layout"] });

		const card = container.querySelector('[data-task-id="TASK-2"]') as HTMLElement;
		await act(async () => card.dispatchEvent(new window.MouseEvent("click", { bubbles: true, metaKey: true })));
		const selection = container.querySelector('[role="toolbar"][aria-label="Task selection"]') as HTMLElement;
		expect(selection).toBeTruthy();
		const row = container.querySelector('[role="toolbar"][aria-label="Board view controls"]') as HTMLElement;
		expect(row.contains(selection)).toBe(false);
		expect(row.compareDocumentPosition(selection) & window.Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
	});
});
