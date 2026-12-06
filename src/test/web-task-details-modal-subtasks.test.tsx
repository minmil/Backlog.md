import { describe, expect, it } from "bun:test";
import { JSDOM } from "jsdom";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import type { Task } from "../types/index.ts";
import type { TaskSchema } from "../schema/types.ts";
import { getDefaultTaskSchema } from "../schema/default-schema.ts";
import { buildDependencyGraph } from "../utils/dependency-graph.ts";
import { TaskDetailsModal } from "../web/components/TaskDetailsModal";
import TaskRelationshipTree from "../web/components/TaskRelationshipTree.tsx";
import { SchemaProvider } from "../web/components/schema/SchemaProvider.tsx";
import { ThemeProvider } from "../web/contexts/ThemeContext";

const STATUSES = ["To Do", "In Progress", "Done"];

const setupDom = () => {
	const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', { url: "http://localhost" });
	globalThis.window = dom.window as unknown as Window & typeof globalThis;
	globalThis.document = dom.window.document as Document;
	globalThis.navigator = dom.window.navigator as Navigator;
	globalThis.localStorage = dom.window.localStorage;

	if (!window.matchMedia) {
		window.matchMedia = () =>
			({
				matches: false,
				media: "",
				onchange: null,
				addListener: () => {},
				removeListener: () => {},
				addEventListener: () => {},
				removeEventListener: () => {},
				dispatchEvent: () => false,
			}) as MediaQueryList;
	}
};

const makeTask = (id: string, status: string, parentTaskId?: string, title?: string): Task =>
	({
		id,
		title: title ?? `Task ${id}`,
		status,
		assignee: [],
		createdDate: "2026-08-17",
		labels: [],
		dependencies: [],
		...(parentTaskId ? { parentTaskId } : {}),
	}) as Task;

const renderModal = (task: Task, availableTasks: Task[], schema = getDefaultTaskSchema()) => {
	setupDom();
	return renderToString(
		<MemoryRouter>
			<ThemeProvider>
				<SchemaProvider initialSchema={schema}>
					<TaskDetailsModal
						task={task}
						isOpen={true}
						onClose={() => {}}
						availableTasks={availableTasks}
						availableStatuses={STATUSES}
						onNavigateToTask={() => {}}
					/>
				</SchemaProvider>
			</ThemeProvider>
		</MemoryRouter>,
	);
};

// Mirrors the real corpus shape this feature was built for: a parent whose children are spread
// across statuses, one of which has children of its own.
const nestedCorpus = (): Task[] => [
	makeTask("TASK-2", "In Progress", undefined, "Parent with six children"),
	makeTask("TASK-2.1", "Done", "TASK-2"),
	makeTask("TASK-2.2", "Done", "TASK-2"),
	makeTask("TASK-2.3", "Done", "TASK-2"),
	makeTask("TASK-2.4", "Done", "TASK-2"),
	makeTask("TASK-2.5", "Done", "TASK-2"),
	makeTask("TASK-2.6", "To Do", "TASK-2", "Child that has children"),
	makeTask("TASK-2.6.1", "Done", "TASK-2.6"),
	makeTask("TASK-2.6.2", "To Do", "TASK-2.6"),
	makeTask("TASK-2.6.3", "To Do", "TASK-2.6"),
	makeTask("TASK-2.6.4", "To Do", "TASK-2.6"),
];

describe("Web task details modal subtask hierarchy", () => {
	it("shows the configured client reference once, in blue in the title row", () => {
		const schema: TaskSchema = structuredClone(getDefaultTaskSchema());
		schema.fields.client_ref = { type: "sequence", label: "Client ref", scope: "status", prefixes: { "To Do": "C" }, pad: 3 };
		schema.ui.task_detail.header = { reference_field: "client_ref", fields: [["status"]], parent_fields: ["status"] };
		const task = { ...makeTask("TASK-2", "To Do"), fieldValues: { client_ref: "C-042" } };
		const html = renderModal(task, [task], schema);
		const document = new JSDOM(html).window.document;
		const heading = document.querySelector("h2#modal-title");
		expect(heading?.textContent).toContain("T-2");
		expect(heading?.textContent).toContain("Task TASK-2");
		expect(heading?.textContent).not.toContain("|");
		expect(document.querySelectorAll('[data-reference-field="client_ref"]')).toHaveLength(1);
		const cardId = heading?.querySelector('[data-reference-field="client_ref"]');
		expect(cardId?.textContent).toBe("C-042");
		expect(cardId?.className).toContain("text-blue-700");
		expect(document.querySelector('[aria-label="Task fields"]')?.textContent).not.toContain("C-042");
	});

	it("shows the task ID at the title's size, with no client reference or parent row", () => {
		const task = makeTask("TASK-2", "To Do");
		const document = new JSDOM(renderModal(task, [task])).window.document;
		const heading = document.querySelector("h2#modal-title");
		expect(heading?.querySelector("[data-header-id]")?.textContent).toBe("T-2");
		expect(heading?.querySelector("[data-header-id]")?.className).not.toContain("text-blue");
		expect(heading?.textContent).toContain("Task TASK-2");
		expect(document.querySelector("[data-reference-field]")).toBeNull();
		expect(heading?.querySelector("[data-header-connector]")).toBeNull();
		// Without a parent there is no breadcrumb row: the title shares its row with the actions.
		expect(document.querySelector("button[title^='TASK-']")).toBeNull();
		expect(heading?.className).toContain("min-h-9");
	});

	it("shows the owner with the shared user pill in the header and the sidebar", () => {
		const task = { ...makeTask("TASK-2", "To Do"), assignee: ["@alice"] };
		const document = new JSDOM(renderModal(task, [task])).window.document;
		expect(document.querySelector('[aria-label="Task fields"] [data-user-chip]')?.textContent).toBe("@alice");
		expect(document.querySelector('[aria-label="Properties"] [data-user-chip]')?.textContent).toBe("@alice");
	});

	it("joins a subtask's header to its parent breadcrumb with a connector", () => {
		const tasks = [makeTask("TASK-4", "Blocked"), makeTask("TASK-4.1", "To Do", "TASK-4")];
		const document = new JSDOM(renderModal(tasks[1] as Task, tasks)).window.document;
		expect(document.querySelector("h2#modal-title [data-header-connector]")).not.toBeNull();
		const breadcrumb = document.querySelector('button[title^="TASK-4 ·"]');
		// The parent's status uses the same pill as the task's own status.
		expect(breadcrumb?.querySelector('[data-field="status"]')?.textContent).toBe("Blocked");
		expect(breadcrumb?.innerHTML).toContain("text-orange-600");
	});

	it("centers the task among its direct relationships with matching cards", () => {
		const tasks = nestedCorpus();
		const child = { ...tasks[6]!, dependencies: ["TASK-2.1"], fieldValues: { client_ref: "C-042" }, acceptanceCriteriaItems: [{ index: 1, text: "Check the map", checked: false }] };
		const dependent = { ...tasks[5]!, dependencies: [child.id] };
		const corpus = [...tasks.slice(0, 5), dependent, child, ...tasks.slice(7)];
		const childWithGraph = { ...child, dependencyGraph: buildDependencyGraph(child, { tasks: corpus, statuses: STATUSES }) };
		const schema: TaskSchema = structuredClone(getDefaultTaskSchema());
		schema.fields.client_ref = { type: "sequence", label: "Client ref", scope: "status", prefixes: { "To Do": "C" }, pad: 3 };
		schema.ui.task_detail.header = { reference_field: "client_ref", fields: [["status"]], parent_fields: ["status"] };
		const html = renderModal(childWithGraph, corpus, schema);
		expect(html.indexOf("data-relationship-map")).toBeGreaterThan(html.indexOf("Check the map"));
		const map = new JSDOM(html).window.document.querySelector("[data-relationship-map]");
		for (const role of ["parent", "prerequisite", "current", "dependent", "subtask"]) {
			expect(map?.querySelector(`[data-task-map-lane="${role}"]`)).not.toBeNull();
		}
		// Each node reads "ID · role" with the status pill, over a one-line title; the client reference stays in the header.
		const current = map?.querySelector('[data-task-map-role="current"]');
		expect(current?.querySelector('[data-task-map-segment="id"]')?.textContent).toBe("T-2.6");
		expect(current?.querySelector('[data-task-map-segment="reference"]')).toBeNull();
		expect(current?.querySelector('[data-task-map-segment="title"]')?.textContent).toBe("Child that has children");
		expect(current?.textContent).toContain("T-2.6 · This task");
		expect(current?.querySelector('[data-field="status"]')?.textContent).toBe("To Do");
		expect(map?.querySelector('[data-task-map-role="parent"]')?.textContent).toContain("· Parent");
		expect(map?.textContent).not.toContain("|");
		expect(current?.getAttribute("aria-current")).toBe("page");
		expect(current?.className).toContain("border-blue-500");
		expect(map?.querySelector('[data-task-map-role="prerequisite"]')?.textContent).toContain("Task TASK-2.1");
		expect(map?.querySelector('[data-task-map-role="dependent"]')?.textContent).toContain("Task TASK-2.5");
		for (const relationship of ["parent", "prerequisite", "dependent", "subtask"]) {
			expect(map?.querySelector(`[data-task-map-connector="${relationship}"]`)).not.toBeNull();
		}
		expect(map?.querySelectorAll("button[data-task-map-role]").length).toBeGreaterThan(4);
	});

	it("shows unresolved prerequisites without a navigation action", () => {
		const task = { ...makeTask("TASK-2", "To Do"), dependencies: ["TASK-404"] };
		const map = new JSDOM(renderModal(task, [task])).window.document.querySelector("[data-relationship-map]");
		const missing = map?.querySelector<HTMLButtonElement>('[data-task-map-role="prerequisite"]');
		expect(missing?.disabled).toBe(true);
		expect(missing?.querySelector('[data-task-map-segment="id"]')?.textContent).toBe("T-404");
		expect(missing?.querySelector('[data-task-map-segment="title"]')?.textContent).toBe("Unknown task");
	});

	it("keeps the current task centered when it has no relationships", () => {
		const tasks = [makeTask("TASK-1", "To Do"), makeTask("TASK-9", "Done")];
		const html = renderModal(tasks[0] as Task, tasks);
		const map = new JSDOM(html).window.document.querySelector("[data-relationship-map]");

		expect(map?.querySelectorAll("button[data-task-map-role]")).toHaveLength(1);
		expect(map?.querySelector('[data-task-map-role="current"] [data-task-map-segment="id"]')?.textContent).toBe("T-1");
		expect(map?.querySelector('[data-task-map-role="current"] [data-task-map-segment="reference"]')).toBeNull();
		expect(html).not.toContain("data-subtask-list");
		expect(html).not.toContain("data-parent-task-id");
	});

	it("branches up to six direct children under the current task and offers the full list", () => {
		const tasks = [...nestedCorpus(), makeTask("TASK-2.7", "To Do", "TASK-2")];
		const document = new JSDOM(renderModal(tasks[0] as Task, tasks)).window.document;
		const lane = document.querySelector('[data-task-map-lane="current"] [data-task-map-lane="subtask"]');
		expect(lane?.textContent).toContain("Subtasks · 7");
		expect(lane?.querySelectorAll('[data-task-map-role="subtask"]')).toHaveLength(6);
		expect(lane?.querySelector('[data-task-map-connector="subtask"]')).not.toBeNull();
		expect(Array.from(lane?.querySelectorAll("button") ?? []).find((button) => button.textContent === "+1 more")).toBeTruthy();
		expect(lane?.textContent).not.toContain("TASK-2.6.1");
	});

	it("lists the current task between upstream and downstream relationships", async () => {
		const tasks = nestedCorpus();
		const child = { ...(tasks[6] as Task), dependencies: ["TASK-2.1"] };
		const corpus = [...tasks.slice(0, 6), child, ...tasks.slice(7)];
		setupDom();
		(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
		const root = createRoot(document.getElementById("root") as HTMLElement);
		await act(async () => {
			root.render(
				<ThemeProvider>
					<SchemaProvider initialSchema={getDefaultTaskSchema()}>
						<TaskRelationshipTree task={child} parent={tasks[0] as Task} subtasks={tasks.slice(7)} tasks={corpus} onNavigate={() => {}} />
					</SchemaProvider>
				</ThemeProvider>,
			);
		});
		const listButton = Array.from(document.querySelectorAll('[aria-label="Relationship view"] button')).find((button) => button.textContent === "List") as HTMLButtonElement;
		await act(async () => {
			listButton.click();
		});
		const roles = Array.from(document.querySelectorAll("[data-task-list-role]")).map((row) => row.getAttribute("data-task-list-role"));
		expect(roles).toEqual(["parent", "prerequisite", "current", "subtask", "subtask", "subtask", "subtask"]);
		const current = document.querySelector<HTMLButtonElement>('[data-task-list-role="current"]');
		expect(current?.textContent).toContain("This task");
		expect(current?.getAttribute("aria-current")).toBe("page");
		expect(current?.disabled).toBe(true);
		await act(async () => root.unmount());
	});

	it("keeps the parent clickable in the breadcrumb and map", () => {
		const tasks = nestedCorpus();
		const child = tasks.find((task) => task.id === "TASK-2.6") as Task;
		const document = new JSDOM(renderModal(child, tasks)).window.document;
		expect(document.querySelector('button[title^="TASK-2 ·"]')?.textContent).toContain("Parent with six children");
		const parent = document.querySelector<HTMLButtonElement>('[data-task-map-role="parent"]');
		expect(parent?.disabled).toBe(false);
		expect(parent?.textContent).toContain("Parent with six children");
	});

	it("offers a Map and List switch with empty relationship placeholders", () => {
		const task = makeTask("TASK-9", "To Do");
		const document = new JSDOM(renderModal(task, [task])).window.document;
		expect(document.querySelector('[aria-label="Relationship view"]')?.textContent).toBe("MapList");
		expect(document.querySelectorAll('[data-task-map-lane="prerequisite"] .border-dashed')).toHaveLength(1);
		expect(document.querySelectorAll('[data-task-map-lane="dependent"] .border-dashed')).toHaveLength(1);
	});

	it("omits the parent section when the parent is absent from the corpus", () => {
		const tasks = [makeTask("TASK-4.1", "To Do", "TASK-4")];
		const html = renderModal(tasks[0] as Task, tasks);

		expect(html).not.toContain("data-parent-task-id");
	});
});
