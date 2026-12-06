import { describe, expect, it } from "bun:test";
import { JSDOM } from "jsdom";
import { renderToString } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import type { Task } from "../types/index.ts";
import type { TaskSchema } from "../schema/types.ts";
import { getDefaultTaskSchema } from "../schema/default-schema.ts";
import { buildDependencyGraph } from "../utils/dependency-graph.ts";
import { TaskDetailsModal } from "../web/components/TaskDetailsModal";
import { SchemaProvider } from "../web/components/schema/SchemaProvider.tsx";
import { ThemeProvider } from "../web/contexts/ThemeContext";

const STATUSES = ["To Do", "In Progress", "Done"];

const setupDom = () => {
	const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost" });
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
	it("shows the configured client reference in the task header", () => {
		const schema: TaskSchema = structuredClone(getDefaultTaskSchema());
		schema.fields.client_ref = { type: "sequence", label: "Client ref", scope: "status", prefixes: { "To Do": "C" }, pad: 3 };
		schema.ui.board.card_id_field = "client_ref";
		const task = { ...makeTask("TASK-2", "To Do"), fieldValues: { client_ref: "C-042" } };
		const html = renderModal(task, [task], schema);
		const document = new JSDOM(html).window.document;
		const heading = document.querySelector("h2#modal-title");
		expect(heading?.textContent).not.toContain("|");
		expect(heading?.textContent).toContain("T-2");
		expect(heading?.textContent).toContain("C-042");
		expect(heading?.textContent).toContain("Task TASK-2");
		expect(heading?.querySelectorAll(".after\\:h-3")).toHaveLength(2);
		const cardId = document.querySelector('[data-card-id-field="client_ref"]');
		expect(cardId?.textContent).toBe("C-042");
		expect(cardId?.className).not.toMatch(/text-(xs|sm|lg|xl)/);
	});

	it("separates the task ID and title when no client reference is configured", () => {
		const task = makeTask("TASK-2", "To Do");
		const document = new JSDOM(renderModal(task, [task])).window.document;
		const heading = document.querySelector("h2#modal-title");
		expect(heading?.textContent).not.toContain("|");
		expect(heading?.textContent).toContain("T-2");
		expect(heading?.textContent).toContain("Task TASK-2");
		expect(heading?.querySelectorAll(".after\\:h-3")).toHaveLength(1);
		expect(heading?.querySelector("[data-card-id-field]")).toBeNull();
	});

	it("centers the task among its direct relationships with matching cards", () => {
		const tasks = nestedCorpus();
		const child = { ...tasks[6]!, dependencies: ["TASK-2.1"], fieldValues: { client_ref: "C-042" }, acceptanceCriteriaItems: [{ index: 1, text: "Check the map", checked: false }] };
		const dependent = { ...tasks[5]!, dependencies: [child.id] };
		const corpus = [...tasks.slice(0, 5), dependent, child, ...tasks.slice(7)];
		const childWithGraph = { ...child, dependencyGraph: buildDependencyGraph(child, { tasks: corpus, statuses: STATUSES }) };
		const schema: TaskSchema = structuredClone(getDefaultTaskSchema());
		schema.fields.client_ref = { type: "sequence", label: "Client ref", scope: "status", prefixes: { "To Do": "C" }, pad: 3 };
		schema.ui.board.card_id_field = "client_ref";
		const html = renderModal(childWithGraph, corpus, schema);
		expect(html.indexOf("data-relationship-map")).toBeGreaterThan(html.indexOf("Check the map"));
		const map = new JSDOM(html).window.document.querySelector("[data-relationship-map]");
		for (const role of ["parent", "prerequisite", "current", "dependent", "subtask"]) {
			expect(map?.querySelector(`[data-task-map-lane="${role}"]`)).not.toBeNull();
		}
		const current = map?.querySelector('[data-task-map-role="current"]');
		expect(current?.querySelector('[data-task-map-segment="id"]')?.textContent).toBe("T-2.6");
		expect(current?.querySelector('[data-task-map-segment="reference"]')?.textContent).toBe("C-042");
		expect(current?.querySelector('[data-task-map-segment="title"]')?.textContent).toBe("Child that has children");
		expect(current?.querySelector('[data-task-map-segment="id"]')?.className).toContain("after:h-3");
		expect(current?.querySelector('[data-task-map-segment="reference"]')?.className).toContain("after:h-3");
		expect(map?.textContent).not.toContain("|");
		expect(current?.getAttribute("aria-current")).toBe("page");
		expect(current?.className).toContain("border-blue-500");
		expect(map?.querySelector('[data-task-map-role="prerequisite"]')?.textContent).toContain("Task TASK-2.1");
		expect(map?.querySelector('[data-task-map-role="dependent"]')?.textContent).toContain("Task TASK-2.5");
		for (const relationship of ["parent", "prerequisite", "dependent", "subtask"]) {
			expect(map?.querySelector(`[data-task-map-connector="${relationship}"]`)).not.toBeNull();
		}
		expect(map?.querySelector('[data-task-map-lane="parent"]')?.className).toContain("lg:w-[135%]");
		expect(map?.querySelector('[data-task-map-lane="subtask"] .border-l-2')).not.toBeNull();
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

	it("lists direct children with their ids and titles", () => {
		const tasks = nestedCorpus();
		const html = renderModal(tasks[0] as Task, tasks);

		expect(html).toContain("data-subtask-list");
		expect(html).toContain('data-subtask-id="TASK-2.1"');
		expect(html).toContain('data-subtask-id="TASK-2.6"');
		expect(html).toContain('aria-label="Open subtask TASK-2.1: Task TASK-2.1 (Done)"');
		expect(html).toContain("Child that has children");
		// Grandchildren are not flattened into the parent's list.
		expect(html).not.toContain('data-subtask-id="TASK-2.6.1"');
	});

	it("summarises progress over direct children only", () => {
		const tasks = nestedCorpus();
		const html = renderModal(tasks[0] as Task, tasks);

		// Five of six direct children are Done; the sixth has its own children but is not itself Done.
		expect(html).toContain("5 of 6 complete");
		expect(html).not.toContain("6 of 10 complete");
	});

	it("marks a child that has children of its own with its nested progress", () => {
		const tasks = nestedCorpus();
		const html = renderModal(tasks[0] as Task, tasks);
		const document = new JSDOM(html).window.document;

		expect(html).toContain('data-nested-progress="1/4"');
		expect(document.querySelector('[data-nested-progress="1/4"]')?.textContent).toBe("1 of 4 complete");
	});

	it("counts only the configured terminal status as complete", () => {
		const tasks = [
			makeTask("TASK-3", "To Do"),
			makeTask("TASK-3.1", "Done", "TASK-3"),
			makeTask("TASK-3.2", "In Progress", "TASK-3"),
			makeTask("TASK-3.3", "To Do", "TASK-3"),
		];
		const html = renderModal(tasks[0] as Task, tasks);

		// In Progress must not be counted as complete.
		expect(html).toContain("1 of 3 complete");
	});

	it("links each child to its canonical task route", () => {
		const tasks = nestedCorpus();
		const html = renderModal(tasks[0] as Task, tasks);

		expect(html).toContain('data-subtask-href="/tasks/TASK-2.1/task-task-21"');
	});

	it("shows the parent task on a child, linked to its canonical route", () => {
		const tasks = nestedCorpus();
		const child = tasks.find((task) => task.id === "TASK-2.6") as Task;
		const html = renderModal(child, tasks);

		expect(html).toContain("data-task-hierarchy");
		expect(html).toContain('data-parent-task-id="TASK-2"');
		expect(html).toContain("Parent with six children");
		expect(html).toContain('aria-label="Open parent task TASK-2: Parent with six children (In Progress)"');
		expect(html).toContain('data-parent-task-href="/tasks/TASK-2/parent-with-six-children"');
	});

	it("omits the parent section when the parent is absent from the corpus", () => {
		const tasks = [makeTask("TASK-4.1", "To Do", "TASK-4")];
		const html = renderModal(tasks[0] as Task, tasks);

		expect(html).not.toContain("data-parent-task-id");
	});
});
