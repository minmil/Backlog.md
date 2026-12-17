import { afterEach, describe, expect, it } from "bun:test";
import { JSDOM } from "jsdom";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { getDefaultTaskSchema } from "../schema/default-schema.ts";
import type { Milestone, Task } from "../types/index.ts";
import BoardPage from "../web/components/BoardPage.tsx";
import { SchemaProvider } from "../web/components/schema/SchemaProvider.tsx";
import TaskList from "../web/components/TaskList.tsx";
import { SnapshotBackend } from "../web/snapshot-backend.ts";

const task = (id: string, overrides: Partial<Task>): Task => ({
	id,
	title: `Card ${id}`,
	status: "To Do",
	assignee: [],
	labels: [],
	dependencies: [],
	createdDate: "2026-01-01",
	...overrides,
});

const STATUSES = ["To Do", "In Progress", "Done"];
const ACTIVE: Milestone[] = [{ id: "m-1", title: "Next release", description: "", rawContent: "" }];
const ARCHIVED: Milestone[] = [{ id: "m-2", title: "Old release", description: "", rawContent: "" }];
const TASKS = [
	task("TASK-1", { assignee: ["@alice"], labels: ["bug", "ui"], milestone: "m-1" }),
	// Names its archived milestone by title.
	task("TASK-2", { labels: ["docs"], milestone: "Old release", status: "Done" }),
	task("TASK-3", { assignee: ["@bob"], status: "In Progress" }),
	task("TASK-4", { assignee: ["@alice", "@bob"], labels: ["Bug"], milestone: "M-1" }),
];

// Each filter set as a link, with the tasks every view must show for it.
const CASES: Array<[string, string[]]> = [
	["assignee=__none&assignee=@bob", ["TASK-2", "TASK-3", "TASK-4"]],
	["milestone=__none", ["TASK-3"]],
	["milestone=m-2", ["TASK-2"]],
	["not.milestone=m-2&not.milestone=__none", ["TASK-1", "TASK-4"]],
	["labels=bug&labels=docs", ["TASK-1", "TASK-2", "TASK-4"]],
	["not.labels=bug&not.status=Done", ["TASK-3"]],
	["excludeStatus=Done&label=ui,docs", ["TASK-1"]],
];

let root: Root | null = null;
afterEach(async () => {
	await act(async () => root?.unmount());
	root = null;
});

const mount = async (element: React.ReactElement): Promise<HTMLElement> => {
	const dom = new JSDOM("<!doctype html><html><body><div id='root'></div></body></html>", { url: "http://localhost/" });
	(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
	globalThis.window = dom.window as unknown as Window & typeof globalThis;
	globalThis.document = dom.window.document;
	globalThis.navigator = dom.window.navigator as unknown as Navigator;
	globalThis.localStorage = dom.window.localStorage as unknown as Storage;
	await act(async () => root?.unmount());
	const container = document.getElementById("root") as HTMLElement;
	root = createRoot(container);
	await act(async () => root?.render(element));
	return container;
};

const schema = getDefaultTaskSchema();
const idsIn = (text: string) => TASKS.map((item) => item.id).filter((id) => text.includes(`Card ${id}`));

const boardTasks = async (query: string) => {
	const container = await mount(
		<MemoryRouter initialEntries={[`/board?${query}`]}>
			<SchemaProvider initialSchema={schema}>
				<BoardPage tasks={TASKS} statuses={STATUSES} milestones={["m-1"]} availableLabels={[]} milestoneEntities={ACTIVE} archivedMilestones={ARCHIVED} isLoading={false} onEditTask={() => {}} />
			</SchemaProvider>
		</MemoryRouter>,
	);
	return idsIn(Array.from(container.querySelectorAll("h4"), (heading) => heading.textContent).join("\n"));
};

const listTasks = async (query: string) => {
	const container = await mount(
		<MemoryRouter initialEntries={[`/tasks?${query}`]}>
			<SchemaProvider initialSchema={schema}>
				<TaskList tasks={TASKS} availableStatuses={STATUSES} availableLabels={[]} availableMilestones={["m-1"]} milestoneEntities={ACTIVE} archivedMilestones={ARCHIVED} onEditTask={() => {}} />
			</SchemaProvider>
		</MemoryRouter>,
	);
	return idsIn(container.querySelector("tbody")?.textContent ?? "");
};

const statisticsTotal = async (query: string) => {
	const backend = new SnapshotBackend({
		formatVersion: 2,
		generatedAt: "2026-01-01T00:00:00Z",
		projectName: "Offline",
		taskCount: TASKS.length,
		archivedTaskCount: 0,
		schema,
		config: { projectName: "Offline", statuses: STATUSES, labels: [], dateFormat: "YYYY-MM-DD" },
		tasks: TASKS,
		archivedTasks: [],
		milestones: ACTIVE,
		archivedMilestones: ARCHIVED,
	});
	return (await (await backend.fetch(`/api/statistics?${query}`)).json()).totalTasks as number;
};

describe("one filter set across views", () => {
	for (const [query, expected] of CASES) {
		it(`shows the same tasks on the Board, All Tasks and Statistics for ${query}`, async () => {
			expect(await boardTasks(query)).toEqual(expected);
			expect(await listTasks(query)).toEqual(expected);
			expect(await statisticsTotal(query)).toBe(expected.length);
		});
	}
});
