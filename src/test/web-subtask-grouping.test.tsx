import { afterEach, describe, expect, it } from "bun:test";
import { JSDOM } from "jsdom";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { getDefaultTaskSchema } from "../schema/default-schema.ts";
import type { Task } from "../types/index.ts";
import { SchemaProvider } from "../web/components/schema/SchemaProvider.tsx";
import TaskColumn from "../web/components/TaskColumn.tsx";
import TaskList from "../web/components/TaskList.tsx";
import type { ReorderTaskPayload } from "../web/lib/api.ts";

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

let activeRoot: Root | null = null;

const setupDom = (url = "http://localhost/") => {
	const dom = new JSDOM("<!doctype html><html><body><div id='root'></div></body></html>", { url });
	(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
	globalThis.window = dom.window as unknown as Window & typeof globalThis;
	globalThis.document = dom.window.document as unknown as Document;
	globalThis.navigator = dom.window.navigator as unknown as Navigator;
	globalThis.localStorage = dom.window.localStorage as unknown as Storage;
};

const mount = (element: React.ReactElement, url?: string): HTMLElement => {
	setupDom(url);
	const container = document.getElementById("root") as HTMLElement;
	activeRoot = createRoot(container);
	act(() => {
		activeRoot?.render(element);
	});
	return container;
};

const click = async (element: Element) => {
	await act(async () => {
		element.dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
		await Promise.resolve();
	});
};

const button = (container: HTMLElement, label: string): HTMLButtonElement => {
	const found = Array.from(container.querySelectorAll("button")).find(
		(candidate) => candidate.textContent?.trim() === label || candidate.getAttribute("aria-label") === label,
	);
	expect(found).toBeTruthy();
	return found as HTMLButtonElement;
};

afterEach(() => {
	if (activeRoot) {
		act(() => {
			activeRoot?.unmount();
		});
		activeRoot = null;
	}
});

describe("All Tasks subtask layout", () => {
	const TASKS = [
		task("TASK-1", { title: "Bravo parent" }),
		task("TASK-1.1", { title: "Zulu child", parentTaskId: "TASK-1", status: "Done" }),
		task("TASK-1.2", { title: "Alpha child", parentTaskId: "TASK-1", milestone: "M1" }),
		task("TASK-2", { title: "Alpha top" }),
		task("TASK-3.1", { title: "Orphan child", parentTaskId: "TASK-3" }),
	];

	const renderList = (url = "/", tasks = TASKS) =>
		mount(
			<MemoryRouter initialEntries={[url]}>
				<SchemaProvider initialSchema={getDefaultTaskSchema()}>
					<TaskList
						tasks={tasks}
						availableStatuses={["To Do", "In Progress", "Done"]}
						availableLabels={[]}
						availableMilestones={["M1"]}
						milestoneEntities={[]}
						archivedMilestones={[]}
						onEditTask={() => {}}
						onNewTask={() => {}}
					/>
				</SchemaProvider>
			</MemoryRouter>,
		);

	const rowIds = (container: HTMLElement) =>
		Array.from(container.querySelectorAll("tbody tr")).map((row) => row.querySelector("td")?.textContent?.trim());

	it("opens with parents folded and shows their subtask progress", () => {
		const container = renderList();
		expect(rowIds(container)).toEqual(["TASK-3.1", "TASK-2", "TASK-1"]);
		const fold = button(container, "Show 2 subtasks of TASK-1");
		expect(fold.getAttribute("aria-expanded")).toBe("false");
		const parentRow = container.querySelectorAll("tbody tr")[2] as HTMLElement;
		expect(parentRow.querySelector("[aria-label='Subtask progress']")?.textContent).toBe("1/2");
		// A subtask whose parent is not listed carries no parent marker: its dotted ID already names the parent.
		expect(container.querySelectorAll("tbody tr")[0]?.textContent).not.toContain("Subtask of");
	});

	it("unfolds a parent to show its subtasks indented under it", async () => {
		const container = renderList();
		await click(button(container, "Show 2 subtasks of TASK-1"));
		expect(rowIds(container)).toEqual(["TASK-3.1", "TASK-2", "TASK-1", "TASK-1.2", "TASK-1.1"]);
		const childTitle = container.querySelectorAll("tbody tr")[3]?.querySelectorAll("td")[1]?.firstElementChild as HTMLElement;
		expect(childTitle.style.paddingLeft).toBe("1.25rem");
		expect(button(container, "Hide 2 subtasks of TASK-1").getAttribute("aria-expanded")).toBe("true");
	});

	it("tones rows by nesting depth in Grouped mode, with one tone for every level past the second", async () => {
		const container = renderList("/", [
			task("TASK-1"),
			task("TASK-1.1", { parentTaskId: "TASK-1" }),
			task("TASK-1.1.1", { parentTaskId: "TASK-1.1" }),
			task("TASK-1.1.1.1", { parentTaskId: "TASK-1.1.1" }),
		]);
		await click(button(container, "Unfold all"));
		const rows = () => Array.from(container.querySelectorAll("tbody tr"));
		expect(rowIds(container)).toEqual(["TASK-1", "TASK-1.1", "TASK-1.1.1", "TASK-1.1.1.1"]);
		expect(rows().map((row) => row.getAttribute("data-depth"))).toEqual([null, "1", "2", "2"]);
		expect(new Set(rows().map((row) => row.className)).size).toBe(3);
		await click(button(container, "Flat"));
		expect(rows().map((row) => row.getAttribute("data-depth"))).toEqual([null, null, null, null]);
		expect(new Set(rows().map((row) => row.className)).size).toBe(1);
	});

	it("sorts within each parent without splitting the group", async () => {
		const container = renderList();
		await click(button(container, "Unfold all"));
		const titleHeader = Array.from(container.querySelectorAll("thead button")).find((element) => element.textContent?.includes("Title"));
		await click(titleHeader as Element);
		expect(rowIds(container)).toEqual(["TASK-2", "TASK-1", "TASK-1.2", "TASK-1.1", "TASK-3.1"]);
		await click(button(container, "Fold all"));
		expect(rowIds(container)).toEqual(["TASK-2", "TASK-1", "TASK-3.1"]);
	});

	it("keeps a parent outside the filter above its matching subtask", () => {
		const container = renderList("/?milestone=M1");
		expect(rowIds(container)).toEqual(["TASK-1", "TASK-1.2"]);
		const parentRow = container.querySelectorAll("tbody tr")[0] as HTMLElement;
		expect(parentRow.hasAttribute("data-context-row")).toBe(true);
		expect(parentRow.title).toBe("Outside the current filter");
		expect(container.textContent).toContain("Showing 1 of 5 tasks");
	});

	it("lists every task on its own in Flat mode, without a parent marker on subtasks", async () => {
		const container = renderList();
		await click(button(container, "Flat"));
		expect(rowIds(container)).toEqual(["TASK-3.1", "TASK-2", "TASK-1", "TASK-1.2", "TASK-1.1"]);
		expect(container.querySelector("[aria-label*='subtasks of']")).toBeNull();
		expect(container.querySelector("tbody")?.textContent).not.toContain("Subtask of");
		expect(localStorage.getItem("backlog.subtaskLayout")).toBe("flat");
	});
});

describe("Board column subtask layout", () => {
	// Saved order: the subtasks are not next to their parent.
	const COLUMN = [
		task("TASK-1.1", { parentTaskId: "TASK-1", ordinal: 1000 }),
		task("TASK-5", { ordinal: 2000 }),
		task("TASK-1", { ordinal: 3000 }),
		task("TASK-1.2", { parentTaskId: "TASK-1", ordinal: 4000 }),
		task("TASK-6", { ordinal: 5000 }),
		task("TASK-9.1", { parentTaskId: "TASK-9", ordinal: 6000 }),
	];

	const renderColumn = (grouped: boolean, payloads: ReorderTaskPayload[]) =>
		mount(
			<SchemaProvider initialSchema={getDefaultTaskSchema()}>
				<TaskColumn
					title="To Do"
					tasks={COLUMN}
					grouped={grouped}
					onTaskUpdate={() => {}}
					onEditTask={() => {}}
					onTaskReorder={(payload) => payloads.push(payload)}
				/>
			</SchemaProvider>,
		);

	const cardIds = (container: HTMLElement) =>
		Array.from(container.querySelectorAll<HTMLElement>("[data-task-id]")).map((card) => card.dataset.taskId);
	const card = (container: HTMLElement, id: string) => container.querySelector(`[data-task-id='${id}']`) as HTMLElement;

	const drag = (target: Element, type: string, data: Record<string, string>) => {
		const event = new window.Event(type, { bubbles: true, cancelable: true });
		Object.defineProperty(event, "dataTransfer", {
			value: { setData: (key: string, value: string) => { data[key] = value; }, getData: (key: string) => data[key] ?? "", effectAllowed: "" },
		});
		target.dispatchEvent(event);
	};

	// jsdom has no layout, so a drag over a card always lands in its lower half: "after" it.
	const dragOnto = async (container: HTMLElement, movedId: string, targetId: string) => {
		const transfer: Record<string, string> = {};
		act(() => drag(card(container, movedId), "dragstart", transfer));
		await act(async () => {
			drag(card(container, targetId), "dragover", transfer);
			await Promise.resolve();
		});
		await act(async () => {
			drag(card(container, targetId), "drop", transfer);
			await Promise.resolve();
		});
	};

	it("shows subtasks under their parent in the same column and leaves the rest unmarked", () => {
		const container = renderColumn(true, []);
		expect(cardIds(container)).toEqual(["TASK-5", "TASK-1", "TASK-1.1", "TASK-1.2", "TASK-6", "TASK-9.1"]);
		const nested = card(container, "TASK-1.1").closest("[role='group']");
		expect(nested?.getAttribute("aria-label")).toBe("Subtask of TASK-1");
		expect(card(container, "TASK-1.1").textContent).not.toContain("Subtask of");
		expect(card(container, "TASK-9.1").textContent).not.toContain("Subtask of");
	});

	it("keeps the saved order and marks no subtask in Flat mode", () => {
		const container = renderColumn(false, []);
		expect(cardIds(container)).toEqual(COLUMN.map((item) => item.id));
		expect(container.querySelector("[role='group']")).toBeNull();
		expect(card(container, "TASK-1.1").textContent).not.toContain("Subtask of");
	});

	it("indents deeper subtasks no further than the first level", () => {
		const container = mount(
			<SchemaProvider initialSchema={getDefaultTaskSchema()}>
				<TaskColumn
					title="To Do"
					tasks={[
						task("TASK-1", { ordinal: 1000 }),
						task("TASK-1.1", { parentTaskId: "TASK-1", ordinal: 2000 }),
						task("TASK-1.1.1", { parentTaskId: "TASK-1.1", ordinal: 3000 }),
					]}
					grouped
					onTaskUpdate={() => {}}
					onEditTask={() => {}}
				/>
			</SchemaProvider>,
		);
		expect(cardIds(container)).toEqual(["TASK-1", "TASK-1.1", "TASK-1.1.1"]);
		const child = card(container, "TASK-1.1").closest("[role='group']") as HTMLElement;
		const grandchild = card(container, "TASK-1.1.1").closest("[role='group']") as HTMLElement;
		expect(grandchild.getAttribute("aria-label")).toBe("Subtask of TASK-1.1");
		expect(grandchild.parentElement?.closest("[role='group']")).toBeNull();
		expect(grandchild.className).toBe(child.className);
	});

	it("moves a parent with its subtasks by saving only the parent's new place", async () => {
		const payloads: ReorderTaskPayload[] = [];
		const container = renderColumn(true, payloads);
		await dragOnto(container, "TASK-1", "TASK-6");
		expect(payloads).toEqual([
			{ taskId: "TASK-1", targetStatus: "To Do", orderedTaskIds: ["TASK-1.1", "TASK-5", "TASK-1.2", "TASK-6", "TASK-1", "TASK-9.1"] },
		]);
	});

	it("keeps a dragged subtask among its siblings", async () => {
		const payloads: ReorderTaskPayload[] = [];
		const container = renderColumn(true, payloads);
		// Dropped after TASK-6, outside its group: it becomes the last subtask of TASK-1.
		await dragOnto(container, "TASK-1.1", "TASK-6");
		expect(payloads).toEqual([
			{ taskId: "TASK-1.1", targetStatus: "To Do", orderedTaskIds: ["TASK-5", "TASK-1", "TASK-1.2", "TASK-1.1", "TASK-6", "TASK-9.1"] },
		]);
	});

	it("moves a card among its siblings with Alt+Up and Alt+Down", async () => {
		const payloads: ReorderTaskPayload[] = [];
		const container = renderColumn(true, payloads);
		const press = async (id: string, key: string) => {
			await act(async () => {
				card(container, id).dispatchEvent(new window.KeyboardEvent("keydown", { key, altKey: true, bubbles: true }));
				await Promise.resolve();
			});
		};
		await press("TASK-1.2", "ArrowUp");
		await press("TASK-1.1", "ArrowUp");
		expect(payloads).toEqual([
			{ taskId: "TASK-1.2", targetStatus: "To Do", orderedTaskIds: ["TASK-1.2", "TASK-1.1", "TASK-5", "TASK-1", "TASK-6", "TASK-9.1"] },
		]);
		expect(container.querySelector("[aria-live]")?.textContent).toBe("TASK-1.1 is already first");
		expect(card(container, "TASK-1.1").getAttribute("aria-keyshortcuts")).toBe("Alt+ArrowUp Alt+ArrowDown");
	});
});
