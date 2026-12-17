import { describe, expect, it } from "bun:test";
import { JSDOM } from "jsdom";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { getDefaultTaskSchema } from "../schema/default-schema.ts";
import type { FieldType, TaskSchema } from "../schema/types.ts";
import { ThemeProvider } from "../web/contexts/ThemeContext.tsx";
import { apiClient } from "../web/lib/api.ts";
import FieldInput from "../web/components/schema/FieldInput.tsx";
import FieldValue from "../web/components/schema/FieldValue.tsx";
import SchemaSidebar from "../web/components/schema/SchemaSidebar.tsx";
import OtherContent from "../web/components/schema/OtherContent.tsx";
import { SchemaProvider, useSchema } from "../web/components/schema/SchemaProvider.tsx";
import SectionBlock from "../web/components/schema/SectionBlock.tsx";

const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost" });
globalThis.window = dom.window as unknown as Window & typeof globalThis;
globalThis.document = dom.window.document;
globalThis.localStorage = dom.window.localStorage;
window.matchMedia = () => ({ matches: false }) as MediaQueryList;
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function schemaWithField(type: FieldType): TaskSchema {
	const schema = structuredClone(getDefaultTaskSchema());
	schema.users = [{ handle: "@alice", name: "Alice", default: true }];
	schema.fields.sample = { type, label: "Sample", values: ["Alpha", "Beta"] };
	return schema;
}

const examples: Array<{ type: FieldType; value: string | number | boolean | string[]; expected: string; control: string }> = [
	{ type: "id", value: "TASK-1", expected: "TASK-1", control: 'type="text"' },
	{ type: "text", value: "Some text", expected: "Some text", control: 'type="text"' },
	{ type: "bool", value: true, expected: "Yes", control: 'type="checkbox"' },
	{ type: "date", value: "2026-10-25", expected: "2026", control: 'type="date"' },
	{ type: "datetime", value: "2026-10-25T09:00:00Z", expected: "2026", control: 'type="text"' },
	{ type: "enum", value: "Alpha", expected: "Alpha", control: "<select" },
	{ type: "multi-enum", value: ["Alpha", "Beta"], expected: "Alpha", control: "chip-input-sample" },
	{ type: "string-list", value: ["first", "second"], expected: "first", control: "chip-input-sample" },
	{ type: "user", value: "@alice", expected: "Alice", control: "<select" },
	{ type: "user-list", value: ["@alice"], expected: "Alice", control: "chip-input-sample" },
	{ type: "task-ref", value: "TASK-2", expected: "TASK-2", control: 'type="text"' },
	{ type: "task-ref-list", value: ["TASK-2"], expected: "TASK-2", control: "chip-input-sample" },
	{ type: "milestone-ref", value: "M-1", expected: "M-1", control: 'type="text"' },
	{ type: "number", value: 7, expected: "7", control: 'type="number"' },
];

describe("schema field components", () => {
	it("re-fetches the schema when the server announces a live update", async () => {
		const originalFetch = apiClient.fetchSchema;
		const first = schemaWithField("enum");
		first.fields.sample = { type: "enum", label: "First", values: ["Alpha", "Beta"] };
		const second = schemaWithField("enum");
		second.fields.sample = { type: "enum", label: "Second", values: ["Alpha", "Beta"] };
		let next = first;
		apiClient.fetchSchema = async () => next;
		const container = document.createElement("div");
		const root = createRoot(container);
		const Label = () => <span>{useSchema().field("sample")?.label}</span>;
		try {
			await act(async () => { root.render(<SchemaProvider><Label /></SchemaProvider>); });
			expect(container.textContent).toBe("First");
			next = second;
			await act(async () => { window.dispatchEvent(new window.Event("backlog-data-updated")); });
			expect(container.textContent).toBe("Second");
		} finally {
			await act(async () => { root.unmount(); });
			apiClient.fetchSchema = originalFetch;
		}
	});

	for (const example of examples) {
		it(`renders ${example.type} through FieldValue`, () => {
			const html = renderToStaticMarkup(<SchemaProvider initialSchema={schemaWithField(example.type)}><FieldValue fieldKey="sample" value={example.value} variant="detail" /></SchemaProvider>);
			expect(html).toContain(example.expected);
		});

		it(`provides a ${example.type} FieldInput`, () => {
			const html = renderToStaticMarkup(<SchemaProvider initialSchema={schemaWithField(example.type)}><FieldInput fieldKey="sample" value={example.value} onChange={() => {}} /></SchemaProvider>);
			expect(html).toContain("Sample");
			expect(html).toContain(example.control);
		});
	}

	it("lets Owner select one configured user", async () => {
		const schema = structuredClone(getDefaultTaskSchema());
		schema.users = [{ handle: "@alice", name: "Alice" }, { handle: "@bob", name: "Bob" }];
		const container = document.createElement("div");
		const root = createRoot(container);
		let selected: unknown = null;
		try {
			await act(async () => { root.render(<SchemaProvider initialSchema={schema}><FieldInput fieldKey="assignee" value={["@alice"]} onChange={(value) => { selected = value; }} /></SchemaProvider>); });
			const input = container.querySelector<HTMLSelectElement>("#schema-field-assignee");
			expect(input?.value).toBe("@alice");
			expect([...input!.options].map((option) => option.textContent)).toEqual(["No owner", "Alice", "Bob"]);
			expect(container.querySelector("#chip-input-assignee")).toBeNull();
			await act(async () => { input!.value = "@bob"; input!.dispatchEvent(new window.Event("change", { bubbles: true })); });
			expect(selected).toEqual(["@bob"]);
		} finally {
			await act(async () => { root.unmount(); });
		}
	});

	it("colours dates green, yellow or red by their urgency", () => {
		const colour = (urgency?: "safe" | "warning" | "urgent") =>
			renderToStaticMarkup(<SchemaProvider initialSchema={schemaWithField("date")}><FieldValue fieldKey="sample" value="2026-10-24" variant="cell" urgency={urgency} /></SchemaProvider>).match(/text-(emerald|amber|red)-600/)?.[1];
		expect(colour("safe")).toBe("emerald");
		expect(colour("warning")).toBe("amber");
		expect(colour("urgent")).toBe("red");
		expect(colour()).toBeUndefined();
	});

	it("counts the days an overdue date has passed", () => {
		const past = new Date();
		past.setDate(past.getDate() - 12);
		const value = `${past.getFullYear()}-${String(past.getMonth() + 1).padStart(2, "0")}-${String(past.getDate()).padStart(2, "0")}`;
		const html = renderToStaticMarkup(<SchemaProvider initialSchema={schemaWithField("date")}><FieldValue fieldKey="sample" value={value} variant="detail" urgency="urgent" /></SchemaProvider>);
		expect(html).toContain("12d overdue");
	});

	it("shows sequence references as read-only and previews assignment on create", () => {
		const schema = schemaWithField("sequence");
		schema.fields.sample = { type: "sequence", label: "Client ref", scope: "project", prefixes: { "Client 1": "C1" }, pad: 3, assign_when: { client_facing: true } };
		schema.fields.project = { ...schema.fields.project!, hidden: false, values: ["Client 1"] };
		schema.fields.client_facing = { type: "bool" };
		const badge = renderToStaticMarkup(<SchemaProvider initialSchema={schema}><FieldValue fieldKey="sample" value="C1-007" variant="card" /></SchemaProvider>);
		expect(badge).toContain("C1-007");
		expect(badge).toContain("bg-gray-100 dark:bg-gray-600");
		const input = renderToStaticMarkup(<SchemaProvider initialSchema={schema}><FieldInput fieldKey="sample" value="C1-007" onChange={() => {}} /></SchemaProvider>);
		expect(input).not.toContain("<input");
		const create = renderToStaticMarkup(<SchemaProvider initialSchema={schema}><SchemaSidebar values={{ project: "Client 1", client_facing: true, sample: null }} onChange={() => {}} mode="create" /></SchemaProvider>);
		expect(create).toContain("Assigned on save");
	});

	it("renders a markdown section", () => {
		const html = renderToStaticMarkup(<ThemeProvider><SchemaProvider><SectionBlock sectionId="description" value="A description" mode="view" /></SchemaProvider></ThemeProvider>);
		expect(html).toContain("A description");
		const editing = renderToStaticMarkup(<ThemeProvider><SchemaProvider><SectionBlock sectionId="description" value="A description" mode="edit" onChange={() => {}} /></SchemaProvider></ThemeProvider>);
		expect(editing).toContain("A description");
	});

	it("renders a checklist section", () => {
		const html = renderToStaticMarkup(<ThemeProvider><SchemaProvider><SectionBlock sectionId="acceptance" value={[{ index: 1, text: "Verified", checked: true }]} mode="view" /></SchemaProvider></ThemeProvider>);
		expect(html).toContain("Verified");
		expect(html).toContain("checked");
		const editing = renderToStaticMarkup(<ThemeProvider><SchemaProvider><SectionBlock sectionId="acceptance" value={[]} mode="edit" onChange={() => {}} /></SchemaProvider></ThemeProvider>);
		expect(editing).toContain("New item");
	});

	it("keeps an empty checklist on the heading line", () => {
		const { window } = new JSDOM("<!doctype html><div></div>");
		const container = window.document.createElement("div");
		container.innerHTML = renderToStaticMarkup(<ThemeProvider><SchemaProvider><SectionBlock sectionId="acceptance" value={[]} mode="view" onAddChecklist={() => {}} /></SchemaProvider></ThemeProvider>);
		const headingRow = container.querySelector("section > div");
		expect(headingRow?.textContent).toContain("None yet");
		expect(headingRow?.querySelector("button")?.textContent).toBe("+ Add");
		expect(container.querySelector("section")?.children.length).toBe(1);
	});

	it("renders a log section", () => {
		const html = renderToStaticMarkup(<ThemeProvider><SchemaProvider><SectionBlock sectionId="log" value={[{ author: "@alice", date: "2026-10-25", createdAt: "2026-10-25T09:00:00Z", body: "Reviewed" }]} mode="view" /></SchemaProvider></ThemeProvider>);
		expect(html).toContain("Reviewed");
		expect(html).toContain("@alice");
		const schema = structuredClone(getDefaultTaskSchema());
		schema.users = [{ handle: "@alice", name: "Alice", default: true }];
		const editing = renderToStaticMarkup(<ThemeProvider><SchemaProvider initialSchema={schema}><SectionBlock sectionId="log" value={[]} mode="edit" onAppendLog={() => {}} /></SchemaProvider></ThemeProvider>);
		expect(editing).toContain("Log author");
		expect(editing).toContain("@alice");
	});

	it("shows log history newest first without changing the stored order", () => {
		const entries = [
			{ author: "@alice", date: "2026-10-20", createdAt: "2026-10-20T09:00:00Z", body: "Old note" },
			{ author: "@alice", date: "2026-10-25", createdAt: "2026-10-25T08:00:00Z", body: "Earlier today" },
			{ author: "@alice", date: "2026-10-25", createdAt: "2026-10-25T09:00:00Z", body: "Newest note" },
			{ author: "@alice", date: "2026-10-25", createdAt: "2026-10-25T09:00:00Z", body: "Newly saved note" },
		];
		const html = renderToStaticMarkup(<ThemeProvider><SchemaProvider><SectionBlock sectionId="log" value={entries} mode="view" bare /></SchemaProvider></ThemeProvider>);
		expect(html.indexOf("Newly saved note")).toBeLessThan(html.indexOf("Newest note"));
		expect(html.indexOf("Newest note")).toBeLessThan(html.indexOf("Earlier today"));
		expect(html.indexOf("Earlier today")).toBeLessThan(html.indexOf("Old note"));
		expect(entries.map((entry) => entry.body)).toEqual(["Old note", "Earlier today", "Newest note", "Newly saved note"]);
	});

	it("hides empty Other content and shows preserved prose", () => {
		expect(renderToStaticMarkup(<OtherContent other="" />)).toBe("");
		expect(renderToStaticMarkup(<OtherContent other="Preserved note" />)).toContain("Preserved note");
	});
});
