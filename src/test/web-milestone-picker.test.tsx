import { afterEach, describe, expect, it } from "bun:test";
import { JSDOM } from "jsdom";
import type React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { getDefaultTaskSchema } from "../schema/default-schema.ts";
import type { Milestone, Task } from "../types/index.ts";
import FieldFilter from "../web/components/schema/FieldFilter.tsx";
import FieldInput from "../web/components/schema/FieldInput.tsx";
import { SchemaProvider } from "../web/components/schema/SchemaProvider.tsx";

const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost" });
globalThis.window = dom.window as unknown as Window & typeof globalThis;
globalThis.document = dom.window.document;
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** A local calendar date `offset` days from today, as stored on a milestone. */
const day = (offset: number): string => {
	const date = new Date();
	date.setDate(date.getDate() + offset);
	return date.toLocaleDateString("en-CA");
};
const milestone = (id: string, title: string, dueDate?: string): Milestone => ({ id, title, dueDate, description: "", rawContent: "" });
// Fictional release trains whose names differ only by their date, as in a busy project.
const milestones = [
	milestone("m-1", `UAT ${day(-14)}`, day(-14)),
	milestone("m-2", `DLY ${day(-2)}`, day(-2)),
	milestone("m-3", `UAT ${day(21)}`, day(21)),
	milestone("m-4", `DLY ${day(3)}`, day(3)),
	milestone("m-5", `UAT ${day(7)}`, day(7)),
	milestone("m-6", "Someday"),
];
const tasks = [
	{ id: "task-1", milestone: "m-5", status: "To Do" },
	{ id: "task-2", milestone: "m-5", status: "Done" },
	{ id: "task-3", milestone: "m-2", status: "Done" },
] as Task[];

let root: Root | null = null;
let selected: unknown;

async function openPicker(element: React.ReactElement) {
	const container = document.createElement("div");
	document.body.append(container);
	root = createRoot(container);
	selected = undefined;
	await act(async () => {
		root?.render(<SchemaProvider initialSchema={getDefaultTaskSchema()}>{element}</SchemaProvider>);
	});
	const trigger = container.querySelector<HTMLButtonElement>('button[aria-haspopup="listbox"]');
	if (!trigger) throw new Error("milestone picker trigger missing");
	await act(async () => { trigger.click(); });
	return trigger;
}
const renderPicker = (value: string | null) => openPicker(<FieldInput fieldKey="milestone" value={value} onChange={(next) => { selected = next; }} milestones={milestones} availableTasks={tasks} />);

const search = () => document.querySelector<HTMLInputElement>('input[role="combobox"]');
const listing = () => [...document.querySelectorAll<HTMLElement>('[role="listbox"] [role="group"]')].map((group) => ({
	group: group.getAttribute("aria-label") ?? "",
	rows: [...group.querySelectorAll<HTMLElement>('[role="option"]')].map((row) => row.dataset.value ?? row.textContent),
}));
const press = (key: string) => act(async () => { search()?.dispatchEvent(new window.KeyboardEvent("keydown", { key, bubbles: true })); });
const type = (text: string) => act(async () => {
	const input = search();
	if (!input) throw new Error("search box missing");
	Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")?.set?.call(input, text);
	input.dispatchEvent(new window.Event("input", { bubbles: true }));
});

afterEach(async () => {
	await act(async () => { root?.unmount(); });
	root = null;
	document.body.innerHTML = "";
});

describe("milestone picker", () => {
	it("lists upcoming milestones nearest first, folds past ones and shows each one's date and tasks", async () => {
		await renderPicker(null);
		expect(document.activeElement).toBe(search());
		expect(listing()).toEqual([
			{ group: "", rows: [""] },
			{ group: "Upcoming", rows: ["m-4", "m-5", "m-3"] },
			{ group: "Past", rows: ["Show 2 past"] },
			{ group: "No date", rows: ["m-6"] },
		]);
		const next = document.querySelector<HTMLElement>('[data-value="m-4"]');
		expect(next?.textContent).toContain("Next");
		expect(next?.textContent).toContain("in 3 days");
		expect(document.querySelector('[data-value="m-5"]')?.textContent).toContain("in 7 days · 1 of 2 open");
		expect(document.querySelector('[data-value="m-3"]')?.textContent).toContain("no tasks");

		await act(async () => { [...document.querySelectorAll<HTMLElement>('[role="option"]')].find((row) => row.textContent === "Show 2 past")?.click(); });
		expect(listing()[2]).toEqual({ group: "Past", rows: ["m-2", "m-1"] });
		expect(document.querySelector('[data-value="m-2"]')?.textContent).toContain("2 days ago · all 1 done");
	});

	it("narrows by every typed word, past ones included, and picks with the keyboard", async () => {
		await renderPicker(null);
		await type("uat");
		expect(listing()).toEqual([{ group: "Upcoming", rows: ["m-5", "m-3"] }, { group: "Past", rows: ["m-1"] }]);
		await type(`uat ${day(21).slice(5)}`);
		expect(listing()).toEqual([{ group: "Upcoming", rows: ["m-3"] }]);
		await press("Enter");
		expect(selected).toBe("m-3");
		expect(search()).toBeNull();
	});

	it("keeps the current milestone on top, even a past one, and clears it from the No row", async () => {
		const trigger = await renderPicker("m-1");
		expect(trigger.textContent).toContain(`UAT ${day(-14)}`);
		expect(listing()[0]).toEqual({ group: "", rows: ["m-1", ""] });
		expect(document.querySelector('[data-value="m-1"]')?.getAttribute("aria-selected")).toBe("true");
		await press("ArrowDown");
		await press("Enter");
		expect(selected).toBeNull();
	});

	it("closes on Escape and returns focus to the field", async () => {
		const trigger = await renderPicker("m-5");
		await press("Escape");
		expect(search()).toBeNull();
		expect(document.activeElement).toBe(trigger);
		expect(selected).toBeUndefined();
	});

	it("filters by milestone with an All choice on top", async () => {
		const trigger = await openPicker(<FieldFilter fieldKey="milestone" value="m-4" onChange={(next) => { selected = next; }} milestones={milestones} tasks={tasks} />);
		expect(trigger.textContent).toBe(`Milestone${milestones[3]?.title}`);
		expect(listing()[0]).toEqual({ group: "", rows: ["m-4", ""] });
		expect(document.querySelector('[role="option"]:not([data-value="m-4"])')?.textContent).toBe("All milestones");
		await press("ArrowDown");
		await press("Enter");
		expect(selected).toBeNull();
	});
});
