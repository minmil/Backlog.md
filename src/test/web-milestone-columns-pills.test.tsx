import { afterEach, describe, expect, it } from "bun:test";
import { JSDOM } from "jsdom";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { getDefaultTaskSchema } from "../schema/default-schema.ts";
import type { TaskSchema } from "../schema/types.ts";
import type { Task } from "../types/index.ts";
import MilestonesPage from "../web/components/MilestonesPage.tsx";
import TaskList from "../web/components/TaskList.tsx";
import { DisplayLanguageProvider } from "../web/components/schema/DisplayLanguageContext.tsx";
import { SchemaProvider } from "../web/components/schema/SchemaProvider.tsx";
import { taskFieldWidth } from "../web/components/task-table-layout.ts";
import { apiClient } from "../web/lib/api.ts";

const task = (id: string, milestone?: string): Task => ({
	id, title: `Task ${id}`, status: "Awaiting Release", priority: "high",
	assignee: ["@alex"], labels: [], dependencies: [], createdDate: "2026-01-01",
	milestone, fieldValues: { client: "Acme", client_ref: "AC-42", secret: "hidden value" },
});

let root: Root | null = null;
function render(schema: TaskSchema, view: "milestones" | "tasks", options: {
	onEditTask?: (task: Task) => void;
	onRefreshData?: () => Promise<void>;
	tasks?: Task[];
	url?: string;
} = {}): HTMLElement {
	const dom = new JSDOM("<!doctype html><html><body><div id='root'></div></body></html>", { url: "http://localhost" });
	(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
	globalThis.window = dom.window as unknown as Window & typeof globalThis;
	globalThis.document = dom.window.document as unknown as Document;
	globalThis.navigator = dom.window.navigator as unknown as Navigator;
	globalThis.localStorage = dom.window.localStorage as unknown as Storage;
	globalThis.HTMLElement = dom.window.HTMLElement;
	const container = document.getElementById("root") as HTMLElement;
	root = createRoot(container);
	const tasks = options.tasks ?? [task("task-1"), task("task-2", "m-1")];
	act(() => root?.render(<MemoryRouter initialEntries={[options.url ?? "/milestones"]}><SchemaProvider initialSchema={schema}>
		<DisplayLanguageProvider>
		{view === "milestones" ? <MilestonesPage
			tasks={tasks} statuses={schema.fields.status?.values ?? []}
			milestoneEntities={[{ id: "m-1", title: "Release", description: "", rawContent: "" }]}
			archivedMilestones={[]} onEditTask={options.onEditTask ?? (() => {})} onRefreshData={options.onRefreshData}
		/> : <TaskList
			tasks={tasks} availableStatuses={schema.fields.status?.values ?? []}
			availableLabels={[]} milestoneEntities={[]}
			archivedMilestones={[]} onEditTask={options.onEditTask ?? (() => {})}
		/>}
		</DisplayLanguageProvider>
	</SchemaProvider></MemoryRouter>));
	// Unassigned starts collapsed; these tests compare its table with the release table.
	const expand = Array.from(container.querySelectorAll("button")).find((button) => button.textContent?.trim() === "Expand");
	if (expand) act(() => expand.dispatchEvent(new window.MouseEvent("click", { bubbles: true })));
	return container;
}

afterEach(() => {
	act(() => root?.unmount());
	root = null;
});

describe("schema milestone columns and pills", () => {
	it("shows the same default header in Unassigned and expanded milestone tables", () => {
		const schema = getDefaultTaskSchema();
		const container = render(schema, "milestones");
		const headers = Array.from(container.querySelectorAll(".overflow-x-auto > .grid")).filter((element) => element.textContent?.includes("Title"));
		expect(headers).toHaveLength(2);
		for (const header of headers) {
			expect(Array.from(header.children, (cell) => cell.textContent?.trim())).toEqual(["", "ID", "Title", "Status", "Priority"]);
		}
	});

	it("uses configured visible columns and renders custom values in both tables", () => {
		const schema = structuredClone(getDefaultTaskSchema());
		schema.fields.status = { ...schema.fields.status!, values: ["To Do", "Awaiting Release", "Done"] };
		schema.fields.client = { type: "enum", label: "Customer", values: ["Acme"] };
		schema.fields.client_ref = { type: "text", label: "Reference" };
		schema.fields.secret = { type: "text", label: "Secret", hidden: true };
		schema.ui.milestone_tasks.columns = ["status", "client", "client_ref", "assignee", "secret", "id", "title"];
		const container = render(schema, "milestones");
		const headers = Array.from(container.querySelectorAll(".overflow-x-auto > .grid")).filter((element) => element.textContent?.includes("Title"));
		expect(headers).toHaveLength(2);
		for (const header of headers) {
			expect(Array.from(header.children, (cell) => cell.textContent?.trim())).toEqual(["", "Status", "Customer", "Reference", "Assignee", "ID", "Title"]);
			const row = header.parentElement?.querySelector("[draggable]") as HTMLElement;
			expect(Array.from(row.children, (cell) => cell.textContent?.trim()).slice(0, 5)).toEqual(["", "Awaiting Release", "Acme", "AC-42", "@alex"]);
			expect(row.textContent).toContain("Acme");
			expect(row.textContent).toContain("AC-42");
			expect(row.textContent).toContain("@alex");
			expect(row.textContent).not.toContain("hidden value");
			expect(row.style.gridTemplateColumns).toBe((header as HTMLElement).style.gridTemplateColumns);
		}
	});

	it("omits ID and Title when they are not configured as milestone columns", () => {
		const schema = structuredClone(getDefaultTaskSchema());
		schema.ui.milestone_tasks.columns = ["status", "priority"];
		const container = render(schema, "milestones");
		const headers = Array.from(container.querySelectorAll(".overflow-x-auto > .grid")).filter((element) => element.textContent?.includes("Status"));
		expect(headers).toHaveLength(2);
		for (const header of headers) {
			expect(Array.from(header.children, (cell) => cell.textContent?.trim())).toEqual(["", "Status", "Priority"]);
			const row = header.parentElement?.querySelector("[draggable]") as HTMLElement;
			expect(row.children).toHaveLength(3);
			expect(row.textContent).not.toContain("Task task-");
		}
	});

	it("sizes IDs from active tasks, bounds Title, and fits tech-action pills", () => {
		const schema = structuredClone(getDefaultTaskSchema());
		schema.fields.tech_action = { type: "enum", label: "Tech action", values: ["Pending triage", "Awaiting prod deployment"] };
		schema.ui.milestone_tasks.columns = ["id", "title", "tech_action"];
		const active = { ...task("T-40.2"), fieldValues: { tech_action: "Awaiting prod deployment" } };
		const archived = { ...task("T-123456789.1"), source: "archived" as const };
		const container = render(schema, "milestones", { tasks: [active, archived] });
		const row = Array.from(container.querySelectorAll("[draggable]")).find((element) => element.textContent?.includes("T-40.2")) as HTMLElement;
		expect(row.style.gridTemplateColumns).toContain("6ch + 1.25rem");
		expect(row.style.gridTemplateColumns).toContain("clamp(18rem, 25vw, 30rem)");
		expect(row.style.gridTemplateColumns).toContain("20ch + 2.5rem");
		const pill = row.querySelector('[data-field="tech_action"]') as HTMLElement;
		expect(pill.textContent).toBe("Awaiting prod deployment");
		expect(pill.className).toContain("rounded-circle");
	});

	it("keeps status pills rounded and on one line while widening both views", () => {
		const schema = structuredClone(getDefaultTaskSchema());
		const defaultWidth = taskFieldWidth("status", schema);
		schema.fields.status = { ...schema.fields.status!, values: ["To Do", "Awaiting Release", "Done"] };
		const widened = taskFieldWidth("status", schema);
		expect(widened).not.toBe(defaultWidth);
		const milestones = render(schema, "milestones");
		const pill = Array.from(milestones.querySelectorAll("[draggable] span")).find((span) => span.textContent === "Awaiting Release") as HTMLElement;
		expect(pill.classList.contains("rounded-circle")).toBe(true);
		expect(pill.classList.contains("whitespace-nowrap")).toBe(true);
		expect(pill.classList.contains("rounded-full")).toBe(false);
		expect(milestones.querySelector("[draggable]")?.getAttribute("style")).toContain(widened);
		act(() => root?.unmount());
		root = null;
		const list = render(schema, "tasks");
		const listPill = Array.from(list.querySelectorAll("td span")).find((span) => span.textContent === "Awaiting Release") as HTMLElement;
		expect(listPill.classList.contains("rounded-circle")).toBe(true);
		expect(listPill.classList.contains("whitespace-nowrap")).toBe(true);
		expect(listPill.classList.contains("rounded-full")).toBe(false);
		expect(list.querySelectorAll("col")[2]?.getAttribute("style")).toContain(widened.match(/\d+ch/)?.[0]);
	});

	it("keeps row click and milestone drag-and-drop working", async () => {
		const originalUpdateTask = apiClient.updateTask;
		const edits: string[] = [];
		const updates: Array<[string, string | undefined]> = [];
		let refreshes = 0;
		apiClient.updateTask = async (id, update) => {
			updates.push([id, update.milestone ?? undefined]);
			return task(id, update.milestone ?? undefined);
		};
		try {
			const container = render(getDefaultTaskSchema(), "milestones", {
				onEditTask: (selected) => edits.push(selected.id),
				onRefreshData: async () => { refreshes++; },
			});
			const unassigned = Array.from(container.querySelectorAll("[draggable]")).find((row) => row.textContent?.includes("task-1")) as HTMLElement;
			act(() => unassigned.click());
			expect(edits).toEqual(["task-1"]);
			const dataTransfer = { effectAllowed: "", dropEffect: "", setData: () => {} };
			const dragStart = new window.Event("dragstart", { bubbles: true });
			Object.defineProperty(dragStart, "dataTransfer", { value: dataTransfer });
			act(() => unassigned.dispatchEvent(dragStart));
			const drop = new window.Event("drop", { bubbles: true, cancelable: true });
			Object.defineProperty(drop, "dataTransfer", { value: dataTransfer });
			await act(async () => {
				container.querySelector("#milestone-m-1")?.dispatchEvent(drop);
			});
			expect(updates).toEqual([["task-1", "m-1"]]);
			expect(refreshes).toBe(1);
		} finally {
			apiClient.updateTask = originalUpdateTask;
		}
	});

	it("renders translated and overdue fields while dimming completed rows", () => {
		const schema = structuredClone(getDefaultTaskSchema());
		schema.fields.client = { type: "text", label: "Client", lang: "en" };
		schema.fields.client_ja = { type: "text", label: "Client", lang: "ja", translation_of: "client" };
		schema.ui.milestone_tasks.columns = ["status", "title", "client", "due_date"];
		schema.fields.due_date = { ...schema.fields.due_date!, overdue_when: { status: ["Done"] } };
		const completed = { ...task("task-3", "m-1"), status: "Done", dueDate: "2026-01-01",
			fieldValues: { client: "Acme", client_ja: "顧客" } };
		const container = render(schema, "milestones", { tasks: [task("task-2", "m-1"), completed], url: "/milestones?lang=ja" });
		const row = Array.from(container.querySelectorAll("[draggable]")).find((element) => element.textContent?.includes("task-3")) as HTMLElement;
		expect(row.textContent).toContain("顧客");
		expect(row.textContent).toContain("overdue");
		expect(row.querySelector(".line-through")).toBeTruthy();
		expect(row.querySelectorAll(".opacity-60").length).toBeGreaterThan(1);
		expect(Array.from(row.querySelectorAll("span")).find((element) => element.textContent === "Done")?.className).toContain("bg-emerald-100");
	});
});
