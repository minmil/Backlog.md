import { afterEach, expect, it } from "bun:test";
import { JSDOM } from "jsdom";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { Link, MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { getDefaultTaskSchema } from "../schema/default-schema.ts";
import type { TaskSchema } from "../schema/types.ts";
import type { Task } from "../types/index.ts";
import type { FilterView } from "../utils/task-filters.ts";
import { SchemaProvider } from "../web/components/schema/SchemaProvider.tsx";
import { useSharedFilterParams } from "../web/components/schema/useSharedFilterParams.ts";
import ViewRow from "../web/components/ViewRow.tsx";
import { useTaskFilters } from "../web/hooks/useTaskFilters.ts";
import { apiClient } from "../web/lib/api.ts";
import { FilterTopBar, filterControls as ui } from "./filter-controls-driver.tsx";

const tasks: Task[] = [
	{ id: "T-1", title: "First", status: "To Do", assignee: [], labels: [], dependencies: [], createdDate: "2026-01-01" },
	{ id: "T-2", title: "Second", status: "In Progress", assignee: [], labels: [], dependencies: [], createdDate: "2026-01-01" },
];
let root: Root | null = null;

function FilteredView({ name, view }: { name: string; view: FilterView }) {
	const [params] = useSharedFilterParams();
	return <main><h1>{name}</h1><ViewRow label={name} filters={useTaskFilters(view, tasks)} /><output data-testid="visible-tasks">{tasks.filter((task) => !params.has("status") || params.getAll("status").includes(task.status)).map((task) => task.title).join(", ")}</output></main>;
}

function PlainView() {
	const location = useLocation();
	return <main><h1>Releases</h1><output data-testid="release-query">{location.search}</output></main>;
}

afterEach(async () => {
	await act(async () => { root?.unmount(); });
	root = null;
});

it("keeps one configured filter through task views and leaves Releases unfiltered", async () => {
	const dom = new JSDOM("<!doctype html><html><body><div id='root'></div></body></html>", { url: "http://localhost/board" });
	(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
	globalThis.window = dom.window as unknown as Window & typeof globalThis;
	globalThis.document = dom.window.document;
	globalThis.navigator = dom.window.navigator as unknown as Navigator;
	globalThis.localStorage = dom.window.localStorage as unknown as Storage;
	const schema = structuredClone(getDefaultTaskSchema());
	schema.ui.task_filters = ["status"];
	const container = document.getElementById("root")!;
	root = createRoot(container);
	await act(async () => {
		root?.render(<MemoryRouter initialEntries={["/board?lang=en"]}><SchemaProvider initialSchema={schema}><FilterTopBar>
			<nav><Link to="/board?lang=en">Board</Link><Link to="/tasks?lang=en">All Tasks</Link><Link to="/statistics?lang=en">Statistics</Link><Link to="/milestones?lang=en">Releases</Link></nav>
			<Routes><Route path="/board" element={<FilteredView name="Board" view="board" />} /><Route path="/tasks" element={<FilteredView name="All Tasks" view="task_list" />} /><Route path="/statistics" element={<FilteredView name="Statistics" view="statistics" />} /><Route path="/milestones" element={<PlainView />} /></Routes>
		</FilterTopBar></SchemaProvider></MemoryRouter>);
	});
	const click = async (selector: string) => {
		const element = document.querySelector<HTMLElement>(selector);
		expect(element).toBeTruthy();
		await act(async () => { element?.click(); });
	};
	await ui.open();
	await ui.tick("In Progress");
	await ui.close();
	expect(container.querySelector('[data-testid="visible-tasks"]')?.textContent).toBe("Second");
	for (const name of ["All Tasks", "Statistics"]) {
		await click(`a[href="/${name === "All Tasks" ? "tasks" : "statistics"}?lang=en"]`);
		expect(container.querySelector("h1")?.textContent).toBe(name);
		expect(container.querySelector('[data-testid="visible-tasks"]')?.textContent).toBe("Second");
	}
	await click('a[href="/milestones?lang=en"]');
	expect(ui.button()).toBeNull();
	expect(container.querySelector('[data-testid="release-query"]')?.textContent).toBe("?lang=en");
	await click('a[href="/board?lang=en"]');
	expect(container.querySelector('[data-testid="visible-tasks"]')?.textContent).toBe("Second");
	const reset = Array.from(container.querySelectorAll("button")).find((button) => button.textContent === "Reset filters");
	await act(async () => { reset?.click(); });
	expect(container.querySelector('[data-testid="visible-tasks"]')?.textContent).toBe("First, Second");
	expect(window.localStorage.getItem("backlog.taskFilters")).toBeNull();
});

function SharedQuery() {
	useSharedFilterParams();
	return <output data-testid="query">{useLocation().search}</output>;
}

it("restores saved filters the built-in schema lacks once the project's schema arrives", async () => {
	const dom = new JSDOM("<!doctype html><html><body><div id='root'></div></body></html>", { url: "http://localhost/tasks" });
	(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
	globalThis.window = dom.window as unknown as Window & typeof globalThis;
	globalThis.document = dom.window.document;
	globalThis.navigator = dom.window.navigator as unknown as Navigator;
	globalThis.localStorage = dom.window.localStorage as unknown as Storage;
	const schema = structuredClone(getDefaultTaskSchema());
	schema.fields.client = { type: "enum", label: "Client", values: ["Acme", "Globex"] };
	schema.fields.due_date = { ...schema.fields.due_date!, overdue_when: { status: ["To Do", "In Progress"] } };
	const saved = "due=soon&client=Acme&status=In+Progress";
	window.localStorage.setItem("backlog.taskFilters", saved);
	let deliver: (next: TaskSchema) => void = () => {};
	const originalFetchSchema = apiClient.fetchSchema;
	apiClient.fetchSchema = () => new Promise<TaskSchema>((resolve) => { deliver = resolve; });
	try {
		const container = document.getElementById("root")!;
		root = createRoot(container);
		await act(async () => {
			root?.render(<MemoryRouter initialEntries={["/tasks?lang=en"]}><SchemaProvider><Routes><Route path="/tasks" element={<SharedQuery />} /></Routes></SchemaProvider></MemoryRouter>);
		});
		const query = () => container.querySelector('[data-testid="query"]')?.textContent;
		expect(query()).toBe("?lang=en");
		expect(window.localStorage.getItem("backlog.taskFilters")).toBe(saved);
		await act(async () => { deliver(schema); });
		expect(query()).toBe(`?lang=en&${saved}`);
		expect(window.localStorage.getItem("backlog.taskFilters")).toBe(saved);
	} finally {
		apiClient.fetchSchema = originalFetchSchema;
	}
});
