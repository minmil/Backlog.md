import { afterEach, describe, expect, it } from "bun:test";
import { JSDOM } from "jsdom";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import type { Task } from "../types/index.ts";
import TaskList from "../web/components/TaskList.tsx";
import { getDefaultTaskSchema } from "../schema/default-schema.ts";
import { SchemaProvider } from "../web/components/schema/SchemaProvider.tsx";
import { pinTimeZone } from "./pin-timezone.ts";

// jsdom performs no layout, so these tests cannot show that the rendered table fits a
// viewport or that no scrollbar appears. They pin the width budget the browser then has
// to honour: every column still renders, Title gets useful space, and the table
// scrolls horizontally when the columns cannot fit the viewport.

const EXPECTED_HEADERS = [
	"ID",
	"Title",
	"Status",
	"Priority",
	"Ordinal",
	"Labels",
	"Assignee",
	"Milestone",
	"Created",
];

const createTask = (overrides: Partial<Task>): Task => ({
	id: "task-1",
	title: "Task",
	status: "To Do",
	assignee: [],
	labels: [],
	dependencies: [],
	createdDate: "2026-01-01",
	...overrides,
});

let activeRoot: Root | null = null;

const setupDom = () => {
	const dom = new JSDOM("<!doctype html><html><body><div id='root'></div></body></html>", { url: "http://localhost" });
	(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
	globalThis.window = dom.window as unknown as Window & typeof globalThis;
	globalThis.document = dom.window.document as unknown as Document;
	globalThis.navigator = dom.window.navigator as unknown as Navigator;
	globalThis.localStorage = dom.window.localStorage as unknown as Storage;
};

const renderTaskList = (customSchema = getDefaultTaskSchema(), customTasks?: Task[]): HTMLElement => {
	setupDom();
	const container = document.getElementById("root");
	expect(container).toBeTruthy();
	activeRoot = createRoot(container as HTMLElement);
	act(() => {
		activeRoot?.render(
			<MemoryRouter>
				<SchemaProvider initialSchema={customSchema}>
				<TaskList
					tasks={customTasks ?? [
						createTask({
							id: "task-101",
							title: "Fit the task table",
							dueDate: "2026-08-10",
							labels: ["ui"],
							fieldValues: { effort: 3 },
							assignee: ["@alex"],
						}),
					]}
					availableStatuses={["To Do", "In Progress", "Done"]}
					availableLabels={["ui"]}
					availableMilestones={[]}
					milestoneEntities={[]}
					archivedMilestones={[]}
					onEditTask={() => {}}
					onNewTask={() => {}}
				/>
				</SchemaProvider>
			</MemoryRouter>,
		);
	});
	return container as HTMLElement;
};

const getTables = (container: HTMLElement): HTMLTableElement[] =>
	Array.from(container.querySelectorAll("table")) as HTMLTableElement[];

const getColumnWidths = (table: HTMLTableElement): (string | null)[] =>
	Array.from(table.querySelectorAll("col")).map((col) => (col as HTMLElement).style.width || null);

const parseRem = (value: string): number => {
	expect(value.endsWith("rem")).toBe(true);
	return Number.parseFloat(value);
};

afterEach(() => {
	if (activeRoot) {
		act(() => {
			activeRoot?.unmount();
		});
		activeRoot = null;
	}
});

describe("TaskList table width budget", () => {
	// The browser renders stored timestamps in the viewer's timezone, so pin one.
	pinTimeZone("Asia/Tokyo");

	it("renders every column", () => {
		const container = renderTaskList();
		const headers = Array.from(container.querySelectorAll("thead th")).map(
			(th) => th.textContent?.replace(/[↕▲▼]/g, "").trim() ?? "",
		);

		expect(headers).toEqual(EXPECTED_HEADERS);
		expect(container.querySelectorAll("tbody tr td")).toHaveLength(EXPECTED_HEADERS.length);
		expect(container.textContent).not.toContain("Due: 2026-08-10");
	});

	it("leaves Title as the only flexible column", () => {
		const container = renderTaskList();
		const widths = getColumnWidths(getTables(container)[0] as HTMLTableElement);

		expect(widths).toHaveLength(EXPECTED_HEADERS.length);
		expect(widths.filter((width) => width === null)).toEqual([null]);
		expect(widths[EXPECTED_HEADERS.indexOf("Title")]).toBeNull();
	});

	it("keeps the header and body tables on the same column widths", () => {
		const container = renderTaskList();
		const [header, body] = getTables(container);

		expect(getColumnWidths(header as HTMLTableElement)).toEqual(getColumnWidths(body as HTMLTableElement));
		expect((header as HTMLTableElement).style.minWidth).toBe((body as HTMLTableElement).style.minWidth);
	});

	it("gives Title a larger minimum width and allows horizontal scrolling", () => {
		const container = renderTaskList();
		const table = getTables(container)[0] as HTMLTableElement;
		const minWidthRem = parseRem(table.style.minWidth);
		const fixedWidthsRem = getColumnWidths(table)
			.filter((width): width is string => width !== null)
			.map(parseRem);
		const fixedTotalRem = fixedWidthsRem.reduce((total, width) => total + width, 0);

		expect(minWidthRem - fixedTotalRem).toBe(20);
		expect(table.parentElement?.className).toContain("overflow-x-auto");
	});

	it("shows the due date only when its column is configured", () => {
		const schema = structuredClone(getDefaultTaskSchema());
		schema.ui.task_list.columns.push("due_date");
		const container = renderTaskList(schema);
		const renderedDue = Array.from(container.querySelectorAll("td span")).find((element) => element.textContent === "2026-08-10");
		expect(renderedDue?.getAttribute("title")).toBeNull();
		expect(container.querySelector("td:nth-child(10)")?.textContent).toContain("2026-08-10");
	});

	it("pins configured leading columns in both header and body", () => {
		const schema = structuredClone(getDefaultTaskSchema());
		schema.ui.task_list.frozen_columns = ["id", "title"];
		schema.ui.task_list.columns = ["status", "priority"];
		const container = renderTaskList(schema);
		const headers = Array.from(container.querySelectorAll("thead th"));
		expect(headers.map((cell) => cell.textContent?.replace(/[↕▲▼]/g, "").trim())).toEqual(["ID", "Title", "Status", "Priority"]);
		expect((headers[0] as HTMLElement).style.left).toBe("0px");
		expect((headers[1] as HTMLElement).style.left).toBe("calc(6rem)");
		expect(headers[0]?.className).toContain("lg:sticky");
		const cells = Array.from(container.querySelectorAll("tbody td"));
		expect((cells[1] as HTMLElement).style.left).toBe("calc(6rem)");
		expect(cells[1]?.className).toContain("lg:sticky");
		expect(cells[2]?.className).not.toContain("lg:sticky");
	});

	it("does not insert ID and Title ahead of an explicit frozen prefix", () => {
		const schema = structuredClone(getDefaultTaskSchema());
		schema.fields.phase = { type: "enum", label: "Phase", values: ["Ready"] };
		schema.ui.task_list.frozen_columns = ["phase"];
		schema.ui.task_list.columns = ["status"];
		const container = renderTaskList(schema);
		expect(Array.from(container.querySelectorAll("thead th"), (cell) => cell.textContent?.replace(/[↕▲▼]/g, "").trim())).toEqual(["Phase", "Status"]);
		expect((container.querySelector("thead th") as HTMLElement).style.left).toBe("0px");
	});

	it("uses schema columns and renders custom field values", () => {
		const schema = structuredClone(getDefaultTaskSchema());
		schema.fields.effort = { type: "number", label: "Effort" };
		schema.ui.task_list.columns = ["status", "effort", "title", "id"];
		const container = renderTaskList(schema);
		const headers = Array.from(container.querySelectorAll("thead th")).map((th) => th.textContent?.replace(/[↕▲▼]/g, "").trim());
		expect(headers).toEqual(["Status", "Effort", "Title", "ID"]);
		expect(Array.from(container.querySelectorAll("tbody tr td")).map((cell) => cell.textContent?.trim())).toEqual(["To Do", "3", expect.stringContaining("Fit the task table"), "task-101"]);
	});

	it("sorts and filters configured custom fields", () => {
		const schema = structuredClone(getDefaultTaskSchema());
		schema.fields.effort = { type: "number", label: "Effort" };
		schema.fields.phase = { type: "enum", label: "Phase", values: ["Ready", "Review"] };
		schema.ui.task_list.columns = ["id", "title", "effort", "phase"];
		schema.ui.task_list.filters = ["phase"];
		const container = renderTaskList(schema, [
			createTask({ id: "task-1", title: "Review task", fieldValues: { effort: 5, phase: "Review" } }),
			createTask({ id: "task-2", title: "Ready task", fieldValues: { effort: 2, phase: "Ready" } }),
		]);
		const effortHeader = Array.from(container.querySelectorAll("th button")).find((button) => button.textContent?.includes("Effort"));
		act(() => effortHeader?.dispatchEvent(new window.MouseEvent("click", { bubbles: true })));
		expect(Array.from(container.querySelectorAll("tbody tr td:first-child")).map((cell) => cell.textContent)).toEqual(["task-2", "task-1"]);
		const phaseFilter = container.querySelector("select[aria-label='Filter board by phase']") as HTMLSelectElement;
		expect(phaseFilter).toBeTruthy();
		act(() => {
			phaseFilter.value = "Review";
			phaseFilter.dispatchEvent(new window.Event("change", { bubbles: true }));
		});
		expect(Array.from(container.querySelectorAll("tbody tr td:first-child")).map((cell) => cell.textContent)).toEqual(["task-1"]);
	});
});
