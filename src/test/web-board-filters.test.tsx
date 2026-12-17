import { afterEach, describe, expect, it } from "bun:test";
import { JSDOM } from "jsdom";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { getDefaultTaskSchema } from "../schema/default-schema.ts";
import type { TaskSchema } from "../schema/types.ts";
import type { Task } from "../types/index.ts";
import BoardPage from "../web/components/BoardPage.tsx";
import { SchemaProvider } from "../web/components/schema/SchemaProvider.tsx";
import { apiClient } from "../web/lib/api.ts";
import { FilterTopBar, filterControls as ui } from "./filter-controls-driver.tsx";
import { pinTimeZone } from "./pin-timezone.ts";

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

const tasks: Task[] = [
	createTask({
		id: "task-101",
		title: "Fix login bug",
		assignee: ["alice"],
		labels: ["bug"],
		milestone: "m-1",
		priority: "high",
		type: "bug",
	}),
	createTask({
		id: "task-102",
		title: "Write docs",
		assignee: ["bob"],
		labels: ["docs"],
		milestone: "m-2",
		priority: "medium",
		type: "docs",
	}),
	createTask({
		id: "task-103",
		title: "Improve board",
		status: "In Progress",
		assignee: ["alice"],
		labels: ["enhancement"],
		milestone: "m-1",
		priority: "low",
		type: "enhancement",
	}),
	createTask({
		id: "task-104",
		title: "Triage unassigned issue",
		labels: ["bug"],
		priority: "medium",
	}),
];

let activeRoot: Root | null = null;

const setupDom = (url = "http://localhost/board") => {
	const dom = new JSDOM("<!doctype html><html><body><div id='root'></div></body></html>", { url });
	(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
	globalThis.window = dom.window as unknown as Window & typeof globalThis;
	globalThis.document = dom.window.document as unknown as Document;
	globalThis.navigator = dom.window.navigator as unknown as Navigator;
	globalThis.localStorage = dom.window.localStorage as unknown as Storage;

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

	const htmlElementPrototype = window.HTMLElement.prototype as unknown as {
		attachEvent?: () => void;
		detachEvent?: () => void;
	};
	if (typeof htmlElementPrototype.attachEvent !== "function") {
		htmlElementPrototype.attachEvent = () => {};
	}
	if (typeof htmlElementPrototype.detachEvent !== "function") {
		htmlElementPrototype.detachEvent = () => {};
	}
};

const renderBoardPage = (
	url?: string,
	options: {
		tasks?: Task[];
		statuses?: string[];
		availableLabels?: string[];
		availablePriorities?: string[];
		availableTypes?: string[];
		schema?: TaskSchema;
		dateFormat?: string;
		onRefreshData?: () => Promise<void>;
		onTasksUpdated?: (tasks: Task[], requestTask: Task) => void;
	} = {},
): HTMLElement => {
	setupDom(url);
	const container = document.getElementById("root");
	expect(container).toBeTruthy();
	const renderedTasks = options.tasks ?? tasks;
	const renderedStatuses = options.statuses ?? ["To Do", "In Progress", "Done"];
	const schema = structuredClone(options.schema ?? getDefaultTaskSchema());
	if (options.availablePriorities) schema.fields.priority!.values = options.availablePriorities;
	if (options.availableTypes) schema.fields.type!.values = options.availableTypes;
	activeRoot = createRoot(container as HTMLElement);
	act(() => {
		activeRoot?.render(
			<BrowserRouter>
				<SchemaProvider initialSchema={schema}>
				<FilterTopBar>
				<BoardPage
					tasks={renderedTasks}
					statuses={renderedStatuses}
					milestones={[]}
					availableLabels={options.availableLabels ?? ["bug", "docs", "enhancement"]}
					availablePriorities={options.availablePriorities}
					availableTypes={options.availableTypes}
					milestoneEntities={[]}
					archivedMilestones={[]}
					isLoading={false}
					onEditTask={() => {}}
					dateFormat={options.dateFormat}
					onRefreshData={options.onRefreshData}
					onTasksUpdated={options.onTasksUpdated}
				/>
				</FilterTopBar>
				</SchemaProvider>
			</BrowserRouter>,
		);
	});
	return container as HTMLElement;
};

const clickElement = async (element: Element) => {
	await act(async () => {
		element.dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
		await Promise.resolve();
	});
};

// A fixed number of event-loop turns is a budget of milliseconds on a fast machine and the
// same milliseconds on a slow one, so the wait is bounded by wall clock instead, and reports
// what it was waiting for rather than `expected true, received false`.
const WAIT_FOR_TIMEOUT_MS = 4000;

const waitFor = async (predicate: () => boolean) => {
	const deadline = Date.now() + WAIT_FOR_TIMEOUT_MS;
	while (!predicate()) {
		if (Date.now() >= deadline) {
			throw new Error(`Timed out after ${WAIT_FOR_TIMEOUT_MS}ms waiting for ${predicate}`);
		}
		await act(async () => {
			await new Promise((resolve) => setTimeout(resolve, 5));
		});
	}
};

const expectVisibleTasks = (container: HTMLElement, expected: string[]) => {
	const text = container.textContent ?? "";
	for (const title of expected) {
		expect(text).toContain(title);
	}
	for (const task of tasks) {
		if (!expected.includes(task.title)) {
			expect(text).not.toContain(task.title);
		}
	}
};

/** Ticks values of one field in the Filter panel and closes it again. */
const choose = async (field: string, ...values: string[]) => {
	await ui.open();
	await ui.field(field);
	await ui.tick(...values);
	await ui.close();
};

const params = () => new URLSearchParams(window.location.search);

afterEach(() => {
	if (activeRoot) {
		act(() => {
			activeRoot?.unmount();
		});
		activeRoot = null;
	}
});

describe("Web board filters", () => {
	it("builds a custom enum filter from the schema and persists its field key in the URL", async () => {
		const schema = structuredClone(getDefaultTaskSchema());
		schema.fields.side = { type: "enum", label: "Side", values: ["Buyer", "Seller"] };
		schema.ui.task_filters = ["side"];
		const container = renderBoardPage(undefined, { schema, tasks: [
			createTask({ id: "task-301", title: "Buyer review", fieldValues: { side: "Buyer" } }),
			createTask({ id: "task-302", title: "Seller review", fieldValues: { side: "Seller" } }),
		] });
		await ui.open();
		expect(ui.fields()).toEqual(["Side"]);
		expect(ui.values()).toEqual(["Buyer", "Seller"]);
		await ui.tick("Buyer");
		expect(params().get("side")).toBe("Buyer");
		expect(container.textContent).toContain("Buyer review");
		expect(container.textContent).not.toContain("Seller review");
	});

	it("reads a custom enum URL filter in any case through the schema", async () => {
		const schema = structuredClone(getDefaultTaskSchema());
		schema.fields.side = { type: "enum", label: "Side", values: ["Buyer", "Seller"] };
		schema.ui.task_filters = ["side"];
		const container = renderBoardPage("http://localhost/board?side=buyer", { schema, tasks: [
			createTask({ id: "task-301", title: "Buyer review", fieldValues: { side: "Buyer" } }),
			createTask({ id: "task-302", title: "Seller review", fieldValues: { side: "Seller" } }),
		] });
		expect(container.textContent).toContain("Buyer review");
		expect(container.textContent).not.toContain("Seller review");
	});
	// The cleanup preview renders stored timestamps in the viewer's timezone, so pin one.
	pinTimeZone("Asia/Tokyo");

	it("publishes every returned reorder task without a foreground refresh", async () => {
		const originalReorderTask = apiClient.reorderTask.bind(apiClient);
		const sourceTask = tasks[0];
		const siblingTask = tasks[1];
		if (!sourceTask || !siblingTask) throw new Error("Expected source and sibling tasks");
		const movedTask: Task = { ...sourceTask, status: "In Progress", ordinal: 2000 };
		const rebalancedSibling: Task = { ...siblingTask, ordinal: 3000 };
		let refreshes = 0;
		const publishedTasks: Task[] = [];
		apiClient.reorderTask = async () => ({
			success: true,
			task: movedTask,
			changedTasks: [rebalancedSibling, movedTask],
		});

		try {
			const container = renderBoardPage(undefined, {
				onRefreshData: async () => {
					refreshes += 1;
				},
				onTasksUpdated: (changedTasks) => publishedTasks.push(...changedTasks),
			});
			const targetHeading = Array.from(container.querySelectorAll("h3")).find(
				(heading) => heading.textContent === "In Progress",
			);
			const targetColumn = targetHeading?.closest(".rounded-lg");
			const dropEvent = new window.Event("drop", { bubbles: true, cancelable: true });
			Object.defineProperty(dropEvent, "dataTransfer", {
				value: {
					getData: (type: string) => (type === "text/plain" ? movedTask.id : type === "text/status" ? "To Do" : ""),
				},
			});

			await act(async () => {
				targetColumn?.dispatchEvent(dropEvent);
				await Promise.resolve();
			});
			await waitFor(() => publishedTasks.length === 2);

			expect(publishedTasks).toEqual([rebalancedSibling, movedTask]);
			expect(refreshes).toBe(0);
		} finally {
			apiClient.reorderTask = originalReorderTask;
		}
	});

	it("filters board cards by assignee, label, type, and priority while updating URL params", async () => {
		const container = renderBoardPage(undefined, {
			availableTypes: ["Bug", "Docs", "Enhancement"],
		});

		// The Filter button sits in the top bar; the board itself has no page title, create button or filter dock.
		expect(ui.button()?.textContent).toBe("Filter");
		expect(container.querySelector("h1, h2")).toBeNull();
		expect(container.querySelector("[aria-label='Task filters']")).toBeNull();
		expectVisibleTasks(container, ["Fix login bug", "Write docs", "Improve board", "Triage unassigned issue"]);

		await choose("Assignee", "alice");
		expect(params().get("assignee")).toBe("alice");
		expectVisibleTasks(container, ["Fix login bug", "Improve board"]);

		await choose("Labels", "bug");
		expect(params().get("labels")).toBe("bug");
		expectVisibleTasks(container, ["Fix login bug"]);

		await choose("Labels", "enhancement");
		expect(params().getAll("labels")).toEqual(["bug", "enhancement"]);
		expectVisibleTasks(container, ["Fix login bug", "Improve board"]);

		await choose("Type", "Bug");
		expect(params().get("type")).toBe("Bug");
		expectVisibleTasks(container, ["Fix login bug"]);

		await choose("Priority", "high");
		expect(params().get("priority")).toBe("high");
		expectVisibleTasks(container, ["Fix login bug"]);

		// The pills sit on their own line below the view row, not inside it.
		const toolbar = container.querySelector("[aria-label='Board view controls']");
		const pills = container.querySelector("[aria-label='Filters in use']");
		expect(toolbar?.contains(pills)).toBe(false);
		expect(toolbar?.parentElement?.contains(pills)).toBe(true);
		expect(ui.pills()).toEqual(["Assignee: alice", "Labels: bug, enhancement", "Type: Bug", "Priority: high"]);
		expect(ui.button()?.getAttribute("aria-label")).toBe("Filter, 4 in use");
	});

	it("renders and filters configured custom priorities", async () => {
		const customTasks = [
			...tasks,
			createTask({
				id: "task-105",
				title: "Escalate production incident",
				priority: "very high",
			}),
		];
		const container = renderBoardPage(undefined, {
			tasks: customTasks,
			availablePriorities: ["Very High", "High", "Medium", "Low", "Very Low"],
		});

		await ui.open();
		await ui.field("Priority");
		expect(ui.values()).toEqual(["Very High", "High", "Medium", "Low", "Very Low"]);
		await ui.tick("Very High");
		const text = container.textContent ?? "";
		expect(params().get("priority")).toBe("Very High");
		expect(text).toContain("Escalate production incident");
		expect(text).toContain("Very High");
		expect(text).not.toContain("Fix login bug");
	});

	it("renders configured task types and reads type filters from the URL in any case", async () => {
		const customTasks = [
			createTask({ id: "task-201", title: "Fix checkout", type: "Bug" }),
			createTask({ id: "task-202", title: "Interview customers", type: "Customer Request" }),
			createTask({ id: "task-203", title: "Unclassified follow-up" }),
		];
		const container = renderBoardPage("http://localhost/board?type=customer%20request", {
			tasks: customTasks,
			availableTypes: ["Bug", "Customer Request"],
		});

		expect(ui.pills()).toEqual(["Type: Customer Request"]);
		await ui.open();
		await ui.field("Type");
		expect(ui.values()).toEqual(["Bug", "Customer Request"]);
		expect(ui.checked()).toEqual(["Customer Request"]);
		expect(container.textContent).toContain("Interview customers");
		expect(container.textContent).not.toContain("Fix checkout");
		expect(container.textContent).not.toContain("Unclassified follow-up");
	});

	it("ignores unsupported task type URL values", async () => {
		const container = renderBoardPage("http://localhost/board?type=unsupported", {
			availableTypes: ["Bug", "Feature"],
		});

		expect(ui.pills()).toEqual([]);
		expectVisibleTasks(container, ["Fix login bug", "Write docs", "Improve board", "Triage unassigned issue"]);
	});

	it("reads mixed-case configured priority URL values", async () => {
		const customTasks = [
			...tasks,
			createTask({
				id: "task-105",
				title: "Escalate production incident",
				priority: "very high",
			}),
		];
		const container = renderBoardPage("http://localhost/board?priority=VeRy%20HiGh", {
			tasks: customTasks,
			availablePriorities: ["Very High", "High", "Medium", "Low"],
		});

		expect(ui.pills()).toEqual(["Priority: Very High"]);
		expect(container.textContent).toContain("Escalate production incident");
		expect(container.textContent).not.toContain("Fix login bug");
	});

	it("ignores unsupported priority URL values", async () => {
		const container = renderBoardPage("http://localhost/board?priority=urgent");

		expect(ui.pills()).toEqual([]);
		expectVisibleTasks(container, ["Fix login bug", "Write docs", "Improve board", "Triage unassigned issue"]);
	});

	it("matches configured label casing against task labels", async () => {
		const container = renderBoardPage(undefined, {
			availableLabels: ["Bug", "Docs", "enhancement"],
		});

		await choose("Labels", "Bug");

		expect(params().get("labels")).toBe("Bug");
		expect(ui.pills()).toEqual(["Labels: Bug"]);
		expectVisibleTasks(container, ["Fix login bug", "Triage unassigned issue"]);
	});

	it("reads filters from URL params and clears them without removing unrelated params", async () => {
		const container = renderBoardPage(
			"http://localhost/board?assignee=alice&label=bug&priority=high&type=bug&view=compact",
			{ availableTypes: ["Bug", "Feature"] },
		);
		expect(ui.pills()).toEqual(["Assignee: alice", "Labels: bug", "Type: Bug", "Priority: high"]);
		expectVisibleTasks(container, ["Fix login bug"]);

		const clearButton = Array.from(container.querySelectorAll("button")).find((button) =>
			button.textContent?.includes("Reset filters"),
		);
		expect(clearButton).toBeTruthy();
		await clickElement(clearButton as HTMLButtonElement);

		const searchParams = new URLSearchParams(window.location.search);
		expect(searchParams.get("assignee")).toBeNull();
		expect(searchParams.getAll("label")).toEqual([]);
		expect(searchParams.getAll("labels")).toEqual([]);
		expect(searchParams.get("priority")).toBeNull();
		expect(searchParams.get("type")).toBeNull();
		expect(searchParams.get("view")).toBe("compact");
		expectVisibleTasks(container, ["Fix login bug", "Write docs", "Improve board", "Triage unassigned issue"]);
	});

	it("uses active board filters for milestone lane metadata", async () => {
		const container = renderBoardPage("http://localhost/board?lane=milestone");

		expect(container.textContent).toContain("m-1");
		expect(container.textContent).toContain("m-2");

		await choose("Assignee", "alice");

		const text = container.textContent ?? "";
		expect(text).toContain("Fix login bug");
		expect(text).toContain("Improve board");
		expect(text).not.toContain("m-2");
		expect(text).not.toContain("Write docs");
	});

	it("shows cleanup on the final configured status column when it is not named Done", () => {
		const container = renderBoardPage(undefined, {
			statuses: ["To Do", "Review", "Closed"],
			tasks: [createTask({ id: "task-200", title: "Closed task", status: "Closed" })],
		});

		const cleanupButtons = Array.from(container.querySelectorAll("button")).filter((button) =>
			button.textContent?.includes("Clean Up Old Tasks"),
		);
		expect(cleanupButtons).toHaveLength(1);
	});

	it("uses the configured date format in the board cleanup preview", async () => {
		const originalGetCleanupPreview = apiClient.getCleanupPreview.bind(apiClient);
		apiClient.getCleanupPreview = async (age) => {
			expect(age).toBe(1);
			return {
				count: 1,
				tasks: [
					{
						id: "task-200",
						title: "Closed task",
						createdDate: "2026-02-09 06:01",
					},
				],
			};
		};

		try {
			const container = renderBoardPage(undefined, {
				statuses: ["To Do", "Review", "Closed"],
				tasks: [createTask({ id: "task-200", title: "Closed task", status: "Closed" })],
				dateFormat: "dd/mm/yyyy",
			});

			const cleanupButton = Array.from(container.querySelectorAll("button")).find((button) =>
				button.textContent?.includes("Clean Up Old Tasks"),
			);
			expect(cleanupButton).toBeTruthy();
			await clickElement(cleanupButton as Element);

			const oneDayButton = Array.from(container.querySelectorAll("button")).find((button) => button.textContent === "1 day");
			expect(oneDayButton).toBeTruthy();
			await clickElement(oneDayButton as Element);

			await waitFor(() => (container.textContent ?? "").includes("09/02/2026 15:01"));
			expect(container.textContent).not.toContain("2026-02-09 06:01");
			const renderedDate = Array.from(container.querySelectorAll("span[title]")).find(
				(element) => element.textContent === "09/02/2026 15:01",
			);
			expect(renderedDate?.getAttribute("title")).toBe("09/02/2026 06:01 (UTC)");
		} finally {
			apiClient.getCleanupPreview = originalGetCleanupPreview;
		}
	});
});
