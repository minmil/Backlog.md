import { afterEach, describe, expect, it } from "bun:test";
import { JSDOM } from "jsdom";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { Milestone, Task } from "../types/index.ts";
import Board from "../web/components/Board.tsx";
import { apiClient, type ReorderTaskPayload } from "../web/lib/api.ts";

const STATUSES = ["To Do", "In Progress", "Done"];
const MILESTONE: Milestone = { id: "Release 1", title: "Release 1", description: "", rawContent: "" };

const task = (id: string, ordinal: number, overrides: Partial<Task> = {}): Task => ({
	id,
	title: `Card ${id}`,
	status: "To Do",
	assignee: [],
	labels: [],
	dependencies: [],
	createdDate: "2026-01-01",
	ordinal,
	...overrides,
});

// The saved order of To Do keeps no group together: TASK-2 sits between TASK-1's subtasks.
const TASKS = [
	task("TASK-1", 1000),
	task("TASK-1.1", 2000, { parentTaskId: "TASK-1" }),
	task("TASK-1.1.1", 3000, { parentTaskId: "TASK-1.1" }),
	task("TASK-2", 4000),
	task("TASK-1.2", 5000, { parentTaskId: "TASK-1" }),
	task("TASK-3", 6000),
	task("TASK-4", 1000, { status: "In Progress" }),
	task("TASK-4.1", 2000, { status: "In Progress", parentTaskId: "TASK-4" }),
	task("TASK-1.3", 3000, { status: "In Progress", parentTaskId: "TASK-1" }),
];
const TO_DO_SAVED = ["TASK-1", "TASK-1.1", "TASK-1.1.1", "TASK-2", "TASK-1.2", "TASK-3"];

let activeRoot: Root | null = null;
const originalReorderTask = apiClient.reorderTask;

afterEach(() => {
	apiClient.reorderTask = originalReorderTask;
	if (activeRoot) {
		act(() => activeRoot?.unmount());
		activeRoot = null;
	}
});

const renderBoard = (tasks: Task[] = TASKS, laneMode: "none" | "milestone" = "none") => {
	const dom = new JSDOM("<!doctype html><html><body><div id='root'></div></body></html>", { url: "http://localhost/board" });
	(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
	globalThis.window = dom.window as unknown as Window & typeof globalThis;
	globalThis.document = dom.window.document as unknown as Document;
	globalThis.navigator = dom.window.navigator as unknown as Navigator;
	const payloads: ReorderTaskPayload[] = [];
	apiClient.reorderTask = async (payload) => {
		payloads.push(payload);
		return { success: true, task: tasks[0] as Task, changedTasks: [] };
	};
	const container = document.getElementById("root") as HTMLElement;
	activeRoot = createRoot(container);
	act(() => {
		activeRoot?.render(
			<Board
				onEditTask={() => {}}
				tasks={tasks}
				statuses={STATUSES}
				isLoading={false}
				milestones={[MILESTONE.title]}
				availableLabels={[]}
				milestoneEntities={[MILESTONE]}
				archivedMilestones={[]}
				laneMode={laneMode}
				onLaneChange={() => {}}
			/>,
		);
	});
	return { container, payloads };
};

const column = (root: ParentNode, status: string): HTMLElement =>
	Array.from(root.querySelectorAll("h3"))
		.find((heading) => heading.textContent === status)
		?.closest(".rounded-lg") as HTMLElement;
const cardIds = (root: ParentNode) =>
	Array.from(root.querySelectorAll<HTMLElement>("[data-task-id]")).map((card) => card.dataset.taskId);
const card = (container: HTMLElement, id: string) => container.querySelector(`[data-task-id='${id}']`) as HTMLElement;
const button = (container: HTMLElement, label: string) => {
	const found = Array.from(container.querySelectorAll("button")).find(
		(candidate) => candidate.getAttribute("aria-label") === label || candidate.textContent?.trim() === label,
	);
	expect(found).toBeTruthy();
	return found as HTMLButtonElement;
};
const foldControls = (container: HTMLElement) =>
	Array.from(container.querySelectorAll("button")).filter((candidate) => / subtasks? of /.test(candidate.getAttribute("aria-label") ?? ""));
const selected = (container: HTMLElement) =>
	Array.from(container.querySelectorAll<HTMLElement>("[aria-selected='true']")).map((element) => element.dataset.taskId);

const click = async (element: Element, modifiers: { ctrlKey?: boolean; shiftKey?: boolean } = {}) => {
	await act(async () => {
		element.dispatchEvent(new window.MouseEvent("click", { bubbles: true, cancelable: true, ...modifiers }));
		await Promise.resolve();
	});
};

const drag = (target: Element, type: string, data: Record<string, string>) => {
	const event = new window.Event(type, { bubbles: true, cancelable: true });
	Object.defineProperty(event, "dataTransfer", {
		value: {
			setData: (key: string, value: string) => {
				data[key] = value;
			},
			getData: (key: string) => data[key] ?? "",
			setDragImage: () => {},
			effectAllowed: "",
		},
	});
	target.dispatchEvent(event);
};

// jsdom has no layout, so a drag over a card always lands in its lower half: "after" it.
const dragOver = async (container: HTMLElement, movedId: string, targetId: string) => {
	const transfer: Record<string, string> = {};
	await act(async () => {
		drag(card(container, movedId), "dragstart", transfer);
		await Promise.resolve();
	});
	await act(async () => {
		drag(card(container, targetId), "dragover", transfer);
		await Promise.resolve();
	});
	return transfer;
};

const drop = async (container: HTMLElement, targetId: string, transfer: Record<string, string>) => {
	await act(async () => {
		drag(card(container, targetId), "drop", transfer);
		await Promise.resolve();
		await Promise.resolve();
	});
};

const press = async (container: HTMLElement, id: string, key: "ArrowUp" | "ArrowDown") => {
	await act(async () => {
		card(container, id).dispatchEvent(new window.KeyboardEvent("keydown", { key, altKey: true, bubbles: true }));
		await Promise.resolve();
		await Promise.resolve();
	});
};

describe("Board subtask folding", () => {
	it("opens unfolded and folds one group at every depth, leaving its cards in other columns", async () => {
		const { container } = renderBoard();
		const toDo = column(container, "To Do");
		expect(cardIds(toDo)).toEqual(["TASK-1", "TASK-1.1", "TASK-1.1.1", "TASK-1.2", "TASK-2", "TASK-3"]);
		expect(foldControls(container).map((control) => control.getAttribute("aria-label"))).toEqual([
			"Hide 3 subtasks of TASK-1",
			"Hide 1 subtask of TASK-1.1",
			"Hide 1 subtask of TASK-4",
		]);
		expect(button(container, "Hide 3 subtasks of TASK-1").getAttribute("aria-expanded")).toBe("true");
		expect(button(container, "Fold all")).toBeTruthy();

		await click(button(container, "Hide 3 subtasks of TASK-1"));
		expect(cardIds(toDo)).toEqual(["TASK-1", "TASK-2", "TASK-3"]);
		const folded = button(container, "Show 3 subtasks of TASK-1");
		expect(folded.getAttribute("aria-expanded")).toBe("false");
		expect(folded.textContent).toBe("3 subtasks");
		// The subtask in another column is its own card and stays.
		expect(cardIds(column(container, "In Progress"))).toEqual(["TASK-4", "TASK-4.1", "TASK-1.3"]);
		// Counts keep every task.
		expect(toDo.querySelector("h3")?.nextElementSibling?.textContent).toBe("6");
		expect(container.textContent).toContain("Showing 9 of 9 tasks");
		expect(button(container, "Unfold all")).toBeTruthy();
	});

	it("folds every group across columns and lanes with Fold all, and Unfold all opens them", async () => {
		const tasks = TASKS.map((item) => (item.id.startsWith("TASK-4") ? { ...item, milestone: MILESTONE.title } : item));
		const { container } = renderBoard(tasks, "milestone");
		const laneCounts = () =>
			Array.from(container.querySelectorAll(".space-y-6 > div > button")).map((header) => header.textContent);
		const countsBefore = laneCounts();
		expect(countsBefore.length).toBe(2);
		expect(cardIds(container)).toHaveLength(9);

		await click(button(container, "Fold all"));
		expect(cardIds(container).sort()).toEqual(["TASK-1", "TASK-1.3", "TASK-2", "TASK-3", "TASK-4"]);
		expect(foldControls(container).every((control) => control.getAttribute("aria-expanded") === "false")).toBe(true);
		expect(laneCounts()).toEqual(countsBefore);

		await click(button(container, "Unfold all"));
		expect(cardIds(container)).toHaveLength(9);
		expect(button(container, "Fold all")).toBeTruthy();
	});

	it("offers folding only in Grouped mode with a group on the board, and keeps it through Flat", async () => {
		const { container } = renderBoard();
		await click(button(container, "Hide 1 subtask of TASK-1.1"));
		await click(button(container, "Flat"));
		expect(foldControls(container)).toEqual([]);
		expect(container.textContent).not.toContain("Fold all");
		expect(cardIds(column(container, "To Do"))).toEqual(TO_DO_SAVED);

		await click(button(container, "Grouped"));
		expect(button(container, "Show 1 subtask of TASK-1.1").getAttribute("aria-expanded")).toBe("false");
		expect(cardIds(column(container, "To Do"))).toEqual(["TASK-1", "TASK-1.1", "TASK-1.2", "TASK-2", "TASK-3"]);

		act(() => activeRoot?.unmount());
		activeRoot = null;
		const separate = renderBoard([task("TASK-1", 1000), task("TASK-1.1", 1000, { parentTaskId: "TASK-1", status: "Done" })]);
		expect(foldControls(separate.container)).toEqual([]);
		expect(separate.container.textContent).not.toContain("Fold all");
	});

	it("drops hidden cards from the selection, and a shift-click range selects visible cards only", async () => {
		const { container } = renderBoard();
		await click(card(container, "TASK-1.2"), { ctrlKey: true });
		await click(card(container, "TASK-2"), { ctrlKey: true });
		expect(selected(container)).toEqual(["TASK-1.2", "TASK-2"]);

		await click(button(container, "Hide 3 subtasks of TASK-1"));
		expect(selected(container)).toEqual(["TASK-2"]);
		expect(container.textContent).toContain("1 selected");

		await click(card(container, "TASK-1"), { ctrlKey: true });
		await click(card(container, "TASK-3"), { shiftKey: true });
		expect(selected(container).sort()).toEqual(["TASK-1", "TASK-2", "TASK-3"]);
	});

	it("drops a card next to a folded group where the indicator shows, keeping the hidden cards' order", async () => {
		const { container, payloads } = renderBoard();
		await click(button(container, "Hide 3 subtasks of TASK-1"));

		const transfer = await dragOver(container, "TASK-3", "TASK-1");
		const indicator = container.querySelector(".bg-blue-500.animate-pulse");
		expect(indicator?.parentElement?.querySelector("[data-task-id]")?.getAttribute("data-task-id")).toBe("TASK-2");
		await drop(container, "TASK-1", transfer);
		expect(payloads.map((payload) => payload.orderedTaskIds)).toEqual([
			["TASK-1", "TASK-1.1", "TASK-1.1.1", "TASK-3", "TASK-2", "TASK-1.2"],
		]);
	});

	it("moves only a dragged folded parent, to where the indicator shows", async () => {
		const { container, payloads } = renderBoard();
		await click(button(container, "Hide 3 subtasks of TASK-1"));
		const transfer = await dragOver(container, "TASK-1", "TASK-2");
		const indicator = container.querySelector(".bg-blue-500.animate-pulse");
		expect(indicator?.parentElement?.querySelector("[data-task-id]")?.getAttribute("data-task-id")).toBe("TASK-3");
		await drop(container, "TASK-2", transfer);
		expect(payloads).toEqual([
			{
				taskId: "TASK-1",
				targetStatus: "To Do",
				orderedTaskIds: ["TASK-1.1", "TASK-1.1.1", "TASK-2", "TASK-1.2", "TASK-1", "TASK-3"],
			},
		]);
	});

	it("moves cards with Alt+Up and Alt+Down past a folded group", async () => {
		const { container, payloads } = renderBoard();
		await click(button(container, "Hide 1 subtask of TASK-1.1"));
		// TASK-1.2 moves above its folded sibling; TASK-1.1.1 keeps its place.
		await press(container, "TASK-1.2", "ArrowUp");
		await click(button(container, "Hide 3 subtasks of TASK-1"));
		// The folded parent moves down past TASK-2, then TASK-2 up past the folded parent.
		await press(container, "TASK-1", "ArrowDown");
		await press(container, "TASK-2", "ArrowUp");
		expect(payloads.map((payload) => [payload.taskId, payload.orderedTaskIds])).toEqual([
			["TASK-1.2", ["TASK-1", "TASK-1.2", "TASK-1.1", "TASK-1.1.1", "TASK-2", "TASK-3"]],
			["TASK-1", ["TASK-1.1", "TASK-1.1.1", "TASK-2", "TASK-1.2", "TASK-1", "TASK-3"]],
			["TASK-2", ["TASK-2", "TASK-1", "TASK-1.1", "TASK-1.1.1", "TASK-1.2", "TASK-3"]],
		]);
	});
});
