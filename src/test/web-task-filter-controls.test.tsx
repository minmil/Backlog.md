import { afterEach, describe, expect, it } from "bun:test";
import { JSDOM } from "jsdom";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter, useLocation } from "react-router-dom";
import { getDefaultTaskSchema } from "../schema/default-schema.ts";
import type { TaskSchema } from "../schema/types.ts";
import type { Milestone, Task } from "../types/index.ts";
import { SchemaProvider } from "../web/components/schema/SchemaProvider.tsx";
import TaskList from "../web/components/TaskList.tsx";
import { FilterTopBar, filterControls as ui } from "./filter-controls-driver.tsx";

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
const MILESTONES: Milestone[] = [{ id: "m-1", title: "Next release", description: "", rawContent: "" }];
const TASKS = [
	task("TASK-1", { assignee: ["@alice"], labels: ["bug", "ui"], milestone: "m-1", dueDate: "2020-01-01" }),
	task("TASK-2", { labels: ["docs"], status: "Done" }),
	task("TASK-3", { assignee: ["@bob"], status: "In Progress" }),
	task("TASK-4", { assignee: ["@alice", "@bob"], labels: ["bug"], milestone: "m-1" }),
];

let root: Root | null = null;
afterEach(async () => {
	await act(async () => root?.unmount());
	root = null;
});

const LocationSearch = () => <output data-testid="location">{useLocation().search}</output>;

const mountList = async (schema: TaskSchema = getDefaultTaskSchema(), tasks: Task[] = TASKS, url = "/tasks") => {
	const dom = new JSDOM("<!doctype html><html><body><div id='root'></div></body></html>", { url: "http://localhost/" });
	(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
	globalThis.window = dom.window as unknown as Window & typeof globalThis;
	globalThis.document = dom.window.document;
	globalThis.navigator = dom.window.navigator as unknown as Navigator;
	globalThis.localStorage = dom.window.localStorage as unknown as Storage;
	const container = document.getElementById("root") as HTMLElement;
	root = createRoot(container);
	await act(async () =>
		root?.render(
			<MemoryRouter initialEntries={[url]}>
				<SchemaProvider initialSchema={schema}>
					<FilterTopBar>
						<TaskList tasks={tasks} availableStatuses={STATUSES} availableLabels={[]} milestoneEntities={MILESTONES} archivedMilestones={[]} onEditTask={() => {}} />
					</FilterTopBar>
					<LocationSearch />
				</SchemaProvider>
			</MemoryRouter>,
		),
	);
	return {
		ids: () => TASKS.map((item) => item.id).filter((id) => container.querySelector("tbody")?.textContent?.includes(`Card ${id}`)),
		params: () => new URLSearchParams(container.querySelector("[data-testid='location']")?.textContent ?? ""),
		count: () => container.querySelector("[role='toolbar']")?.textContent?.match(/Showing \d+ of \d+ tasks/)?.[0],
	};
};

describe("the Filter button and its panel", () => {
	it("lists the view's fields and applies several values at once, keeping the panel open", async () => {
		const view = await mountList();
		expect(ui.button()?.getAttribute("aria-label")).toBe("Filter");
		expect(ui.button()?.querySelector("span")).toBeNull();
		await ui.open();
		expect(ui.dialog()?.getAttribute("aria-label")).toBe("Filters");
		expect(ui.fields()).toEqual(["Status", "Assignee", "Labels", "Milestone", "Priority", "Type"]);
		expect(ui.values()).toEqual(["To Do", "In Progress", "Done"]);

		await ui.tick("Done", "To Do");
		expect(ui.dialog()).toBeTruthy();
		expect(ui.checked()).toEqual(["To Do", "Done"]);
		expect(view.params().getAll("status")).toEqual(["To Do", "Done"]);
		expect(view.ids()).toEqual(["TASK-1", "TASK-2", "TASK-4"]);
		expect(ui.pills()).toEqual(["Status: To Do, Done"]);
		expect(ui.button()?.getAttribute("aria-label")).toBe("Filter, 1 in use");
		expect(ui.button()?.textContent).toBe("Filter1");
		expect(ui.fields()[0]).toBe("Status2");

		await ui.tick("In Progress");
		expect(ui.pills()).toEqual(["Status: 3 selected"]);
	});

	it("offers Unassigned and the empty milestone first, names people and milestones, and searches a long list", async () => {
		const schema = structuredClone(getDefaultTaskSchema());
		schema.users = [{ handle: "@alice", name: "Alice Archer" }, { handle: "@bob", name: "Bob Baker" }];
		const many = Array.from({ length: 9 }, (_, index) => task(`TASK-${index + 10}`, { labels: [`client ${index + 1}`] }));
		await mountList(schema, [...TASKS, ...many]);
		await ui.open();
		await ui.field("Assignee");
		expect(ui.values()).toEqual(["Unassigned", "Alice Archer", "Bob Baker"]);
		await ui.field("Milestone");
		expect(ui.values()).toEqual(["No milestone", "Next release"]);
		await ui.field("Labels");
		expect(ui.values()).toHaveLength(12);
		const search = document.querySelector<HTMLInputElement>("[role='dialog'] input[aria-label='Search Labels']");
		expect(search).toBeTruthy();
		await ui.field("Status");
		expect(document.querySelector("[role='dialog'] input")).toBeNull();
	});

	it("offers a field only once there is a value to pick", async () => {
		await mountList(getDefaultTaskSchema(), [...TASKS, task("TASK-5", { reporter: "@carol" })]);
		await ui.open();
		expect(ui.fields()).toEqual(["Status", "Assignee", "Reporter", "Labels", "Milestone", "Priority", "Type"]);
	});

	it("searches more than eight fields by name and keeps one height while moving between them", async () => {
		const schema = structuredClone(getDefaultTaskSchema());
		for (const name of ["Region", "Team", "Phase", "Stage"])
			schema.fields[name.toLowerCase()] = { type: "enum", label: name, values: Array.from({ length: 12 }, (_, index) => `${name} ${index}`) };
		await mountList(schema);
		await ui.open();
		const search = document.querySelector<HTMLInputElement>("input[aria-label='Search filter fields']");
		expect(document.activeElement).toBe(search);
		const body = () => ui.dialog()?.firstElementChild as HTMLElement;
		const height = body().style.height;
		expect(height).toBe("385px");
		await ui.field("Region");
		expect(body().style.height).toBe(height);

		await act(async () => {
			const setValue = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")?.set;
			setValue?.call(search, "ta");
			search?.dispatchEvent(new window.Event("input", { bubbles: true }));
		});
		expect(ui.fields()).toEqual(["Status", "Stage"]);
		await ui.key("ArrowDown", search);
		expect(document.activeElement?.textContent).toBe("Status");
		await ui.key("ArrowUp");
		expect(document.activeElement).toBe(search);
		expect(body().style.height).toBe(height);
	});

	it("switches between All, Due soon and Overdue beside the Filter button, without a pill or a count", async () => {
		const schema = structuredClone(getDefaultTaskSchema());
		if (schema.fields.due_date) schema.fields.due_date.overdue_when = { status: ["To Do", "In Progress"] };
		const soon = new Date();
		soon.setDate(soon.getDate() + 3);
		const inThreeDays = `${soon.getFullYear()}-${String(soon.getMonth() + 1).padStart(2, "0")}-${String(soon.getDate()).padStart(2, "0")}`;
		const view = await mountList(schema, [...TASKS, task("TASK-5", { dueDate: inThreeDays })]);
		const deadline = document.querySelector("[data-testid='top-bar'] [role='group'][aria-label='Deadline']");
		const choices = () => Array.from(deadline?.querySelectorAll("button") ?? []);
		expect(choices().map((button) => button.textContent)).toEqual(["All", "Due soon", "Overdue"]);
		expect(deadline?.nextElementSibling).toBe(ui.button());
		const choose = (name: string) => ui.click(choices().find((button) => button.textContent === name));

		await choose("Overdue");
		expect(view.params().get("due")).toBe("overdue");
		expect(view.count()).toBe("Showing 1 of 5 tasks");
		await choose("Due soon");
		expect(view.params().get("due")).toBe("soon");
		expect(view.count()).toBe("Showing 2 of 5 tasks");
		expect(ui.pills()).toEqual([]);
		expect(ui.button()?.getAttribute("aria-label")).toBe("Filter");
		await ui.open();
		expect(ui.fields()).not.toContain("Overdue");
		await ui.close();

		await ui.reset();
		expect(view.params().has("due")).toBe(false);
		expect(deadline?.querySelector("[aria-pressed='true']")?.textContent).toBe("All");
		expect(view.count()).toBe("Showing 5 of 5 tasks");
	});

	it("opens an older overdue=1 link on Overdue, and shows no switch when no date can be overdue", async () => {
		const schema = structuredClone(getDefaultTaskSchema());
		if (schema.fields.due_date) schema.fields.due_date.overdue_when = { status: ["To Do"] };
		const view = await mountList(schema, TASKS, "/tasks?overdue=1");
		expect(document.querySelector("[aria-label='Deadline'] [aria-pressed='true']")?.textContent).toBe("Overdue");
		expect(view.ids()).toEqual(["TASK-1"]);
		await act(async () => root?.unmount());
		await mountList();
		expect(document.querySelector("[aria-label='Deadline']")).toBeNull();
		expect(ui.button()?.textContent).toBe("Filter");
	});

	it("is absent from a view with no filters configured", async () => {
		const schema = structuredClone(getDefaultTaskSchema());
		schema.ui.task_list.filters = [];
		const view = await mountList(schema, TASKS, "/tasks?status=Done");
		expect(ui.button()).toBeNull();
		expect(view.ids()).toEqual(["TASK-1", "TASK-2", "TASK-3", "TASK-4"]);
		expect(ui.resetLink()).toBeUndefined();
	});
});

describe("filter pills", () => {
	it("negates a field, reopens its values at the pill, and removes it with its close button", async () => {
		const view = await mountList();
		await ui.open();
		await ui.field("Labels");
		await ui.tick("bug");
		await ui.condition("is not");
		expect(view.params().getAll("not.labels")).toEqual(["bug"]);
		expect(view.ids()).toEqual(["TASK-2", "TASK-3"]);
		expect(ui.pills()).toEqual(["Labels: not bug"]);
		await ui.close();
		expect(ui.dialog()).toBeNull();
		expect(document.activeElement).toBe(ui.button());

		await ui.openPill("Labels");
		expect(ui.dialog()?.getAttribute("aria-label")).toBe("Labels filter");
		expect(ui.checked()).toEqual(["bug"]);
		expect(document.querySelector("[role='dialog'] button[aria-pressed='true']")?.textContent).toBe("is not");
		await ui.condition("is");
		expect(ui.pills()).toEqual(["Labels: bug"]);
		expect(view.ids()).toEqual(["TASK-1", "TASK-4"]);

		await ui.removePill("Labels");
		expect(ui.pills()).toEqual([]);
		expect(view.params().has("labels")).toBe(false);
		expect(view.ids()).toEqual(["TASK-1", "TASK-2", "TASK-3", "TASK-4"]);
	});

	it("keeps is not chosen before any value", async () => {
		const view = await mountList();
		await ui.open();
		await ui.condition("is not");
		await ui.tick("Done");
		expect(view.params().getAll("not.status")).toEqual(["Done"]);
		expect(ui.pills()).toEqual(["Status: not Done"]);
	});

	it("shows Reset filters next to the count only while a filter is in use, and clears them all", async () => {
		const view = await mountList(getDefaultTaskSchema(), TASKS, "/tasks?status=Done&assignee=@alice");
		expect(view.count()).toBe("Showing 0 of 4 tasks");
		expect(ui.pills()).toEqual(["Status: Done", "Assignee: @alice"]);
		await ui.reset();
		expect(view.params().toString()).toBe("");
		expect(view.count()).toBe("Showing 4 of 4 tasks");
		expect(ui.resetLink()).toBeUndefined();
		expect(ui.pills()).toEqual([]);
	});
});

describe("filter keyboard use", () => {
	it("moves between fields and values with the arrow keys, ticks with Space and returns focus on Escape", async () => {
		const view = await mountList();
		await ui.open();
		expect(document.activeElement?.textContent).toBe("Status");
		await ui.key("ArrowDown");
		await ui.key("ArrowDown");
		expect(document.activeElement?.textContent).toBe("Labels");
		expect(document.querySelector("[role='dialog'] [role='group'][aria-label$=' values']")?.getAttribute("aria-label")).toBe("Labels values");
		await ui.key("ArrowRight");
		expect(document.activeElement?.textContent).toBe("bug");
		await ui.key("ArrowDown");
		await ui.key(" ");
		expect(document.activeElement?.textContent).toBe("docs");
		expect(document.activeElement?.getAttribute("aria-checked")).toBe("true");
		expect(view.params().getAll("labels")).toEqual(["docs"]);
		await ui.key("ArrowLeft");
		expect(document.activeElement?.textContent).toBe("Labels1");
		await ui.key("Escape");
		expect(ui.dialog()).toBeNull();
		expect(document.activeElement).toBe(ui.button());

		await ui.openPill("Labels");
		expect(document.activeElement?.textContent).toBe("docs");
		await ui.key("Enter");
		expect(ui.pills()).toEqual([]);
	});

	it("names its controls and announces the is / is not switch", async () => {
		await mountList();
		await ui.open();
		const condition = document.querySelector("[role='dialog'] [role='group'][aria-label='Status condition']");
		expect(Array.from(condition?.querySelectorAll("button") ?? [], (button) => [button.textContent, button.getAttribute("aria-pressed")])).toEqual([["is", "true"], ["is not", "false"]]);
		expect(document.querySelector("[role='dialog'] [aria-label='Clear the Status filter']")).toBeTruthy();
		await ui.tick("Done");
		expect(document.querySelector("[aria-label='Remove the Status filter']")).toBeTruthy();
		expect(ui.button()?.getAttribute("aria-expanded")).toBe("true");
	});
});
