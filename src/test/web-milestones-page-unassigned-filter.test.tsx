import { afterEach, describe, expect, it } from "bun:test";
import { JSDOM } from "jsdom";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import type { Milestone, Task } from "../types/index.ts";
import MilestonesPage from "../web/components/MilestonesPage";

const statuses = ["To Do", "In Progress", "Done"];

const milestones: Milestone[] = [{ id: "m-1", title: "Release 1", description: "", rawContent: "" }];

const makeTask = (overrides: Partial<Task>): Task => ({
	id: "task-1",
	title: "Task",
	status: "To Do",
	assignee: [],
	labels: [],
	dependencies: [],
	createdDate: "2024-01-01",
	...overrides,
});

let root: Root | null = null;
afterEach(() => {
	act(() => root?.unmount());
	root = null;
});

/** The page's markup with the Unassigned section opened, as these tests read its rows. */
const renderMilestonesPage = (tasks: Task[], configuredStatuses = statuses): string => {
	const dom = new JSDOM("<!doctype html><html><body><div id='root'></div></body></html>", { url: "http://localhost" });
	(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
	globalThis.window = dom.window as unknown as Window & typeof globalThis;
	globalThis.document = dom.window.document as unknown as Document;
	globalThis.navigator = dom.window.navigator as unknown as Navigator;
	globalThis.localStorage = dom.window.localStorage as unknown as Storage;
	const container = document.getElementById("root") as HTMLElement;
	root = createRoot(container);
	act(() =>
		root?.render(
			<MemoryRouter>
				<MilestonesPage
					tasks={tasks}
					statuses={configuredStatuses}
					milestoneEntities={milestones}
					archivedMilestones={[]}
					onEditTask={() => {}}
				/>
			</MemoryRouter>,
		),
	);
	const expand = Array.from(container.querySelectorAll("button")).find((button) => button.textContent?.trim() === "Expand");
	if (expand) act(() => expand.dispatchEvent(new window.MouseEvent("click", { bubbles: true })));
	return container.innerHTML;
};

const getUnassignedCount = (html: string): string | undefined => {
	const normalizedHtml = html.replaceAll("<!-- -->", "");
	const match = normalizedHtml.match(/Unassigned tasks[\s\S]*?\((\d+)\)/);
	return match?.[1];
};

describe("MilestonesPage unassigned filtering", () => {
	it("hides done unassigned tasks and counts only non-done unassigned tasks", () => {
		const html = renderMilestonesPage([
			makeTask({ id: "task-1", title: "Unassigned active", status: "To Do" }),
			makeTask({ id: "task-2", title: "Unassigned done", status: "Done" }),
			makeTask({ id: "task-3", title: "Milestone active", milestone: "m-1", status: "To Do" }),
		]);

		expect(html).toContain("Unassigned active");
		expect(html).not.toContain("Unassigned done");
		expect(getUnassignedCount(html)).toBe("1");
		expect(html).toContain("Milestone active");
	});

	it("shows an empty state when all unassigned tasks have the final status", () => {
		const html = renderMilestonesPage([
			makeTask({ id: "task-1", title: "Done unassigned", status: "Done" }),
			makeTask({ id: "task-2", title: "Another done unassigned", status: "Done" }),
		]);

		expect(html).toContain("No active unassigned tasks. Completed tasks are hidden.");
		expect(html).not.toContain("Done unassigned");
		expect(html).not.toContain("Another done unassigned");
		expect(getUnassignedCount(html)).toBe("0");
	});

	it("uses the configured final status for progress and unassigned rows", () => {
		const html = renderMilestonesPage(
			[
				makeTask({ id: "task-1", title: "Done unassigned", status: "Done" }),
				makeTask({ id: "task-2", title: "Closed unassigned", status: "Closed" }),
				makeTask({ id: "task-3", title: "Done milestone", milestone: "m-1", status: "Done" }),
				makeTask({ id: "task-4", title: "Closed milestone", milestone: "m-1", status: "Closed" }),
			],
			["To Do", "Done", "Closed"],
		);

		expect(getUnassignedCount(html)).toBe("1");
		expect(html).toContain("Done unassigned");
		expect(html).not.toContain("Closed unassigned");
		expect(html).toContain("50%");
		expect(html).toMatch(/line-through[^>]*>Closed milestone/);
		expect(html).not.toMatch(/line-through[^>]*>Done milestone/);
	});

	it("keeps milestone-assigned groups rendering with existing behavior", () => {
		const html = renderMilestonesPage([
			makeTask({ id: "task-1", title: "Unassigned done", status: "Done" }),
			makeTask({ id: "task-2", title: "Milestone task", milestone: "m-1", status: "In Progress" }),
		]);

		expect(html).toContain("Release 1");
		expect(html).toContain("Milestone task");
		expect(html).not.toContain("Unassigned done");
	});
});
