import { afterEach, describe, expect, it } from "bun:test";
import { JSDOM } from "jsdom";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { getDefaultTaskSchema } from "../schema/default-schema.ts";
import type { Task } from "../types/index.ts";
import { TaskDetailsModal } from "../web/components/TaskDetailsModal.tsx";
import { SchemaProvider } from "../web/components/schema/SchemaProvider.tsx";
import { ThemeProvider } from "../web/contexts/ThemeContext.tsx";
import { apiClient, type SchemaTaskWrite } from "../web/lib/api.ts";
import { setNativeInputValue } from "./react-dom-input.ts";

const originalFetchSchema = apiClient.fetchSchema;
const originalPatch = apiClient.patchSchemaTask;
let root: Root | null = null;

function setupDom(): HTMLElement {
	const dom = new JSDOM("<!doctype html><html><body><div id='root'></div></body></html>", { url: "http://localhost" });
	(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
	globalThis.window = dom.window as unknown as Window & typeof globalThis;
	globalThis.document = dom.window.document;
	globalThis.navigator = dom.window.navigator;
	globalThis.localStorage = dom.window.localStorage;
	globalThis.HTMLElement = dom.window.HTMLElement;
	globalThis.HTMLInputElement = dom.window.HTMLInputElement;
	globalThis.HTMLTextAreaElement = dom.window.HTMLTextAreaElement;
	globalThis.HTMLSelectElement = dom.window.HTMLSelectElement;
	globalThis.requestAnimationFrame = (callback: FrameRequestCallback) => window.setTimeout(callback, 0);
	globalThis.cancelAnimationFrame = (handle: number) => window.clearTimeout(handle);
	window.matchMedia = () => ({ matches: false }) as MediaQueryList;
	const prototype = window.HTMLElement.prototype as unknown as { attachEvent?: () => void; detachEvent?: () => void };
	prototype.attachEvent ??= () => {};
	prototype.detachEvent ??= () => {};
	return document.getElementById("root") as HTMLElement;
}

afterEach(() => {
	if (root) act(() => root?.unmount());
	root = null;
	apiClient.fetchSchema = originalFetchSchema;
	apiClient.patchSchemaTask = originalPatch;
});

describe("schema task modal", () => {
	it("shows only the header fields the schema lists, in their groups and order", async () => {
		const container = setupDom();
		const schema = structuredClone(getDefaultTaskSchema());
		schema.fields.client_ref = { type: "sequence", label: "Client ref" };
		schema.fields.side = { type: "enum", label: "Side", values: ["them"] };
		schema.fields.tech_action = { type: "enum", label: "Tech action", values: ["Awaiting client input"] };
		schema.fields.category = { type: "enum", label: "Category", values: ["Bug fix"] };
		schema.users = [{ handle: "@alice", name: "Alice Ito", default: true }];
		schema.ui.task_detail.header = { reference_field: "client_ref", fields: [["tech_action", "status", "side"], ["assignee", "due_date"]], parent_fields: [] };
		apiClient.fetchSchema = async () => schema;
		const task = {
			id: "T-7", title: "Confirm encoding", status: "Blocked", assignee: ["@alice"], labels: [], dependencies: [], createdDate: "2026-10-22", dueDate: "2099-01-01",
			fieldValues: { client_ref: "OKA-003", side: "them", tech_action: "Awaiting client input", category: "Bug fix" },
		} as Task;
		root = createRoot(container);
		await act(async () => { root?.render(<ThemeProvider><SchemaProvider initialSchema={schema}><TaskDetailsModal task={task} isOpen onClose={() => {}} /></SchemaProvider></ThemeProvider>); });
		expect(container.querySelector("#modal-title")?.textContent).toContain("Confirm encoding");
		// The reference is shown once, in the title row.
		expect(container.querySelector("#modal-title")?.textContent).toContain("OKA-003");
		const pills = container.querySelector('[aria-label="Task fields"]');
		expect(pills?.textContent).not.toContain("OKA-003");
		// Category has a value but is not listed, so it stays out of the header.
		expect(pills?.textContent).not.toContain("Bug fix");
		expect(Array.from(pills?.querySelectorAll("[data-field]") ?? [], (element) => element.getAttribute("data-field"))).toEqual(["tech_action", "status", "side", "due_date"]);
		expect(pills?.querySelector("[data-user-chip]")?.textContent).toBe("Alice Ito");
		expect(pills?.querySelector('[data-field="due_date"]')?.textContent).toMatch(/^Due in \d+ days$/);
		expect(pills?.querySelectorAll('[aria-hidden="true"].border-l')).toHaveLength(1);
	});

	it("leaves the header row out when the schema configures no header fields", async () => {
		const container = setupDom();
		const schema = structuredClone(getDefaultTaskSchema());
		delete schema.ui.task_detail.header;
		apiClient.fetchSchema = async () => schema;
		const task = { id: "T-8", title: "Plain header", status: "To Do", assignee: ["@alice"], labels: [], dependencies: [], createdDate: "2026-10-22" } as Task;
		root = createRoot(container);
		await act(async () => { root?.render(<ThemeProvider><SchemaProvider initialSchema={schema}><TaskDetailsModal task={task} isOpen onClose={() => {}} /></SchemaProvider></ThemeProvider>); });
		expect(container.querySelector("#modal-title")?.textContent).toContain("Plain header");
		expect(container.querySelector('[aria-label="Task fields"]')).toBeNull();
	});

	it("toggles multiple checklist sections directly in preview and saves each change", async () => {
		const container = setupDom();
		const schema = structuredClone(getDefaultTaskSchema());
		schema.sections.release_items = { kind: "checklist", title: "Release items" };
		apiClient.fetchSchema = async () => schema;
		const task = {
			id: "TASK-13", title: "Monthly extract", status: "To Do", assignee: [], labels: [], dependencies: [], createdDate: "2026-10-25",
			sections: {
				acceptance: [{ index: 1, text: "UAT is ready", checked: false }],
				release_items: [{ index: 1, text: "UAT definition", checked: true }],
			},
		} as Task;
		const patches: SchemaTaskWrite[] = [];
		apiClient.patchSchemaTask = async (_id, patch) => { patches.push(patch); return task; };
		root = createRoot(container);
		await act(async () => { root?.render(<ThemeProvider><SchemaProvider initialSchema={schema}><TaskDetailsModal task={task} isOpen onClose={() => {}} /></SchemaProvider></ThemeProvider>); });
		const acceptance = Array.from(container.querySelectorAll("section")).find((item) => item.querySelector("h2")?.textContent?.startsWith("Acceptance Criteria"));
		const release = Array.from(container.querySelectorAll("section")).find((item) => item.querySelector("h2")?.textContent?.startsWith("Release items"));
		const acceptanceBox = acceptance?.querySelector<HTMLInputElement>('input[type="checkbox"]');
		const releaseBox = release?.querySelector<HTMLInputElement>('input[type="checkbox"]');
		expect(acceptanceBox?.disabled).toBe(false);
		expect(releaseBox?.disabled).toBe(false);
		await act(async () => { acceptanceBox?.click(); });
		await act(async () => { releaseBox?.click(); });
		expect(patches[0]?.history_group).toMatch(/^[a-f0-9-]{36}$/);
		expect(patches[1]?.history_group).toBe(patches[0]?.history_group);
		expect(patches.map(({ history_group: _group, ...patch }) => patch)).toEqual([
			{ checklist: [{ section: "acceptance", op: "check", index: 1 }] },
			{ checklist: [{ section: "release_items", op: "uncheck", index: 1 }] },
		]);
		expect(acceptanceBox?.checked).toBe(true);
		expect(releaseBox?.checked).toBe(false);
	});

	it("resets the modal scroll position when navigating to another task", async () => {
		const container = setupDom();
		const schema = structuredClone(getDefaultTaskSchema());
		apiClient.fetchSchema = async () => schema;
		const first = { id: "TASK-11", title: "Parent", status: "To Do", assignee: [], labels: [], dependencies: [], createdDate: "2026-10-25" } as Task;
		const second = { ...first, id: "TASK-11.1", title: "Subtask" } as Task;
		root = createRoot(container);
		const render = async (task: Task) => { await act(async () => { root?.render(<ThemeProvider><SchemaProvider initialSchema={schema}><TaskDetailsModal task={task} isOpen onClose={() => {}} /></SchemaProvider></ThemeProvider>); }); };
		await render(first);
		const dialog = container.querySelector<HTMLElement>('[role="dialog"]');
		expect(dialog).toBeTruthy();
		if (dialog) dialog.scrollTop = 400;
		await render(second);
		expect(dialog?.scrollTop).toBe(0);
	});

	it("shows only populated read fields, resolves milestone titles, and puts readiness in the graph summary", async () => {
		const container = setupDom();
		const schema = structuredClone(getDefaultTaskSchema());
		schema.fields.project = { type: "enum", core: true, label: "Client", values: ["Client 2"] };
		schema.fields.title = { ...schema.fields.title!, lang: "en" };
		schema.fields.title_ja = { type: "text", label: "Title (JA)", lang: "ja", translation_of: "title" };
		schema.sections.description_ja = { kind: "markdown", title: "Description (JA)", lang: "ja", translation_of: "description" };
		apiClient.fetchSchema = async () => schema;
		const task = {
			id: "TASK-11.2", title: "Place disclaimer", status: "To Do", assignee: [], labels: [], dependencies: ["TASK-11.1"], createdDate: "2026-10-25", milestone: "m-2",
			fields: { title: "Place disclaimer", title_ja: "免責文言", status: "To Do", milestone: "m-2", dependencies: ["TASK-11.1"] },
			sections: { description: "English text", description_ja: "日本語" },
			readiness: { isReady: true, isBlocked: false, blockingDependencies: [], missingDependencies: [] },
		} as Task;
		root = createRoot(container);
		await act(async () => { root?.render(<ThemeProvider><SchemaProvider initialSchema={schema}><TaskDetailsModal task={task} isOpen onClose={() => {}} milestoneEntities={[{ id: "m-2", title: "Release 2026-11-13", description: "", rawContent: "" }]} /></SchemaProvider></ThemeProvider>); });
		const properties = container.querySelector('[aria-label="Properties"]');
		expect(properties?.textContent).toContain("Release 2026-11-13");
		expect(properties?.textContent).not.toContain("Client 2");
		expect(container.textContent).toContain("English text");
		expect(container.textContent).not.toContain("日本語");

	});

	it("creates a task with schema fields and sections", async () => {
		const container = setupDom();
		const schema = structuredClone(getDefaultTaskSchema());
		schema.fields.side = { type: "enum", label: "Side", values: ["Buyer", "Seller"] };
		schema.users = [{ handle: "@alice", name: "Alice", default: true }];
		apiClient.fetchSchema = async () => schema;
		const submissions: SchemaTaskWrite[] = [];
		root = createRoot(container);
		await act(async () => { root?.render(<ThemeProvider><SchemaProvider initialSchema={schema}><TaskDetailsModal isOpen onClose={() => {}} onSubmit={async (input) => { submissions.push(input); }} /></SchemaProvider></ThemeProvider>); });
		const title = container.querySelector<HTMLInputElement>("#schema-field-title");
		const description = container.querySelector<HTMLTextAreaElement>('textarea.w-md-editor-text-input');
		expect(description).toBeTruthy();
		await act(async () => {
			if (title) setNativeInputValue(title, "New schema task");
			if (description) setNativeInputValue(description, "A schema section");
		});
		const side = container.querySelector<HTMLSelectElement>("#schema-field-side");
		await act(async () => {
			const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, "value")?.set;
			setter?.call(side, "Buyer");
			side?.dispatchEvent(new window.Event("change", { bubbles: true }));
		});
		const criterion = container.querySelector<HTMLTextAreaElement>('textarea[placeholder="New item"]');
		await act(async () => { if (criterion) setNativeInputValue(criterion, "Ready for review"); });
		const acceptance = Array.from(container.querySelectorAll("section")).find((item) => item.querySelector("h2")?.textContent?.startsWith("Acceptance Criteria"));
		await act(async () => { Array.from(acceptance?.querySelectorAll("button") ?? []).find((button) => button.textContent === "Add")?.click(); });
		const updateBody = container.querySelector<HTMLInputElement>('input[aria-label="New update"]');
		await act(async () => { if (updateBody) setNativeInputValue(updateBody, "Created by Alice"); });
		await act(async () => { container.querySelector<HTMLButtonElement>('button[type="submit"]')?.click(); });
		await act(async () => { container.querySelector<HTMLButtonElement>('button[title="Save"]')?.click(); });
		expect(submissions).toEqual([{ title: "New schema task", fields: { status: "To Do", assignee: ["@alice"], reporter: "@alice", side: "Buyer" }, sections: { description: "A schema section" }, checklist: [{ section: "acceptance", op: "add", text: "Ready for review" }], update: { section: "log", body: "Created by Alice", author: "@alice", date: container.querySelector<HTMLInputElement>('input[aria-label="Update date"]')?.value } }]);

	});

	it("lets create mode clear the schema default assignee explicitly", async () => {
		const container = setupDom();
		const schema = structuredClone(getDefaultTaskSchema());
		schema.users = [{ handle: "@alice", name: "Alice", default: true }];
		apiClient.fetchSchema = async () => schema;
		const submissions: SchemaTaskWrite[] = [];
		root = createRoot(container);
		await act(async () => { root?.render(<ThemeProvider><SchemaProvider initialSchema={schema}><TaskDetailsModal isOpen onClose={() => {}} onSubmit={async (input) => { submissions.push(input); }} /></SchemaProvider></ThemeProvider>); });
		const owner = container.querySelector<HTMLSelectElement>("#schema-field-assignee");
		await act(async () => { if (owner) { owner.value = ""; owner.dispatchEvent(new window.Event("change", { bubbles: true })); } });
		const title = container.querySelector<HTMLInputElement>("#schema-field-title");
		await act(async () => { if (title) setNativeInputValue(title, "Unassigned task"); });
		await act(async () => { container.querySelector<HTMLButtonElement>('button[title="Save"]')?.click(); });
		expect(submissions[0]?.fields?.assignee).toEqual([]);
	});
	it("edits the title pair in the header and flags the translation that was not changed", async () => {
		const container = setupDom();
		const schema = structuredClone(getDefaultTaskSchema());
		schema.fields.title = { ...schema.fields.title!, lang: "en" };
		schema.fields.title_ja = { type: "text", label: "課題名", lang: "ja", translation_of: "title" };
		apiClient.fetchSchema = async () => schema;
		const task = { id: "TASK-2", title: "Confirm encoding", status: "To Do", assignee: [], labels: [], dependencies: [], createdDate: "2026-10-25", fields: { status: "To Do", title_ja: "文字コード確認" } } as Task;
		root = createRoot(container);
		await act(async () => { root?.render(<ThemeProvider><SchemaProvider initialSchema={schema}><TaskDetailsModal task={task} isOpen onClose={() => {}} /></SchemaProvider></ThemeProvider>); });
		await act(async () => { container.querySelector<HTMLButtonElement>('button[title="Edit"]')?.click(); });
		const titleRow = container.querySelector("#modal-title")?.parentElement;
		expect(container.querySelector("#modal-title")?.textContent).toContain("T-2");
		expect(container.querySelector("#modal-title")?.textContent).not.toContain("Confirm encoding");
		expect(titleRow?.querySelector("#schema-field-title")).toBeTruthy();
		expect(titleRow?.querySelector("#schema-field-title_ja")).toBeTruthy();
		expect(container.querySelectorAll("#schema-field-title")).toHaveLength(1);
		expect(container.querySelector('label[for="schema-field-title"]')?.textContent).toBe("EN Title *");
		expect(container.querySelector('label[for="schema-field-title_ja"]')?.textContent).toBe("JA 課題名");
		expect(titleRow?.textContent).not.toContain("Check translation");
		await act(async () => { setNativeInputValue(container.querySelector<HTMLInputElement>("#schema-field-title_ja")!, "文字コードの確認"); });
		expect(container.querySelector('label[for="schema-field-title"]')?.parentElement?.textContent).toContain("Check translation");
		expect(container.querySelector('label[for="schema-field-title_ja"]')?.parentElement?.textContent).not.toContain("Check translation");
	});

	it("leaves managed fields out of Other fields while editing", async () => {
		const container = setupDom();
		const schema = structuredClone(getDefaultTaskSchema());
		schema.fields.side = { type: "enum", label: "Side", values: ["Buyer", "Seller"] };
		schema.ui.task_detail.field_sections = [{ title: "Workflow", fields: ["status"] }];
		apiClient.fetchSchema = async () => schema;
		const task = { id: "TASK-3", title: "Managed fields", status: "To Do", assignee: [], labels: [], dependencies: [], createdDate: "2026-10-25", fields: { status: "To Do" } } as Task;
		root = createRoot(container);
		await act(async () => { root?.render(<ThemeProvider><SchemaProvider initialSchema={schema}><TaskDetailsModal task={task} isOpen onClose={() => {}} /></SchemaProvider></ThemeProvider>); });
		await act(async () => { container.querySelector<HTMLButtonElement>('button[title="Edit"]')?.click(); });
		const other = container.querySelector('[aria-label="Other fields"]');
		expect(other?.textContent).toContain("Side");
		expect(other?.textContent).not.toContain("Created");
		expect(other?.textContent).not.toContain("Updated");
	});

	it("shows a custom field in the sidebar and saves it through one PATCH", async () => {
		const container = setupDom();
		const schema = structuredClone(getDefaultTaskSchema());
		schema.fields.side = { type: "enum", label: "Side", values: ["Buyer", "Seller"] };
		apiClient.fetchSchema = async () => schema;
		const task = {
			id: "TASK-1", title: "Schema task", status: "To Do", assignee: [], labels: [], dependencies: [], createdDate: "2026-10-25",
			fields: { side: "Buyer", status: "To Do" },
		} as Task;
		const patches: SchemaTaskWrite[] = [];
		apiClient.patchSchemaTask = async (_id, patch) => { patches.push(patch); return task; };
		root = createRoot(container);
		await act(async () => {
			root?.render(<ThemeProvider><SchemaProvider initialSchema={schema}><TaskDetailsModal task={task} isOpen onClose={() => {}} /></SchemaProvider></ThemeProvider>);
		});
		expect(container.textContent).toContain("Side");
		await act(async () => {
			container.querySelector<HTMLButtonElement>('button[title="Edit"]')?.click();
		});
		const select = container.querySelector<HTMLSelectElement>("#schema-field-side");
		expect(select).toBeTruthy();
		await act(async () => {
			const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, "value")?.set;
			setter?.call(select, "Seller");
			select?.dispatchEvent(new window.Event("change", { bubbles: true }));
		});
		await act(async () => {
			container.querySelector<HTMLButtonElement>('button[title="Save"]')?.click();
		});
		expect(patches[0]?.history_group).toMatch(/^[a-f0-9-]{36}$/);
		expect(patches.map(({ history_group: _group, ...patch }) => patch)).toEqual([{ fields: { side: "Seller" } }]);
	});

	it("preserves dirty schema fields while applying clean same-task refresh values", async () => {
		const container = setupDom();
		const schema = structuredClone(getDefaultTaskSchema());
		schema.fields.side = { type: "enum", label: "Side", values: ["Buyer", "Seller"] };
		apiClient.fetchSchema = async () => schema;
		const task = { id: "TASK-4", title: "Refresh task", status: "To Do", assignee: [], labels: [], dependencies: [], createdDate: "2026-10-25", fields: { side: "Buyer", status: "To Do" }, sections: { description: "Old description", acceptance: [], log: [] } } as Task;
		root = createRoot(container);
		const render = async (value: Task) => { await act(async () => { root?.render(<ThemeProvider><SchemaProvider initialSchema={schema}><TaskDetailsModal task={value} isOpen onClose={() => {}} /></SchemaProvider></ThemeProvider>); }); };
		await render(task);
		await act(async () => { container.querySelector<HTMLButtonElement>('button[title="Edit"]')?.click(); });
		const side = container.querySelector<HTMLSelectElement>("#schema-field-side");
		await act(async () => { const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, "value")?.set; setter?.call(side, "Seller"); side?.dispatchEvent(new window.Event("change", { bubbles: true })); });
		await render({ ...task, sections: { description: "Fresh description", acceptance: [], log: [] } } as Task);
		expect(container.querySelector<HTMLSelectElement>("#schema-field-side")?.value).toBe("Seller");
		expect(container.querySelector<HTMLTextAreaElement>("textarea.w-md-editor-text-input")?.value).toBe("Fresh description");
	});

	it("renders configured sections and saves checklist edits through one PATCH", async () => {
		const container = setupDom();
		const schema = structuredClone(getDefaultTaskSchema());
		schema.sections.delivery_notes = { kind: "markdown", title: "Delivery Notes" };
		apiClient.fetchSchema = async () => schema;
		const task = {
			id: "TASK-2", title: "Section task", status: "To Do", assignee: [], labels: [], dependencies: [], createdDate: "2026-10-25",
			fields: { status: "To Do" },
			sections: { description: "Description from schema", acceptance: [], log: [], delivery_notes: "UAT details" },
			other: "Preserved loose note",
		} as Task;
		const patches: SchemaTaskWrite[] = [];
		apiClient.patchSchemaTask = async (_id, patch) => { patches.push(patch); return task; };
		root = createRoot(container);
		await act(async () => {
			root?.render(<ThemeProvider><SchemaProvider initialSchema={schema}><TaskDetailsModal task={task} isOpen onClose={() => {}} /></SchemaProvider></ThemeProvider>);
		});
		expect(container.textContent).toContain("UAT details");
		expect(container.textContent).toContain("Preserved loose note");
		await act(async () => { container.querySelector<HTMLButtonElement>('button[title="Edit"]')?.click(); });
		const input = container.querySelector<HTMLTextAreaElement>('textarea[placeholder="New item"]');
		expect(input).toBeTruthy();
		await act(async () => { if (input) setNativeInputValue(input, "Ready for review"); });
		const section = Array.from(container.querySelectorAll("section")).find((item) => item.querySelector("h2")?.textContent?.startsWith("Acceptance Criteria"));
		await act(async () => { Array.from(section?.querySelectorAll("button") ?? []).find((button) => button.textContent === "Add")?.click(); });
		await act(async () => { container.querySelector<HTMLButtonElement>('button[title="Save"]')?.click(); });
		expect(patches[0]?.history_group).toMatch(/^[a-f0-9-]{36}$/);
		expect(patches.map(({ history_group: _group, ...patch }) => patch)).toEqual([{ checklist: [{ section: "acceptance", op: "replace", items: [{ index: 1, text: "Ready for review", checked: false }] }] }]);
	});

	it("posts a human update with the selected author and date", async () => {
		const container = setupDom();
		const schema = structuredClone(getDefaultTaskSchema());
		schema.users = [{ handle: "@alice", name: "Alice", default: true }];
		const task = { id: "TASK-3", title: "Update task", status: "To Do", assignee: [], labels: [], dependencies: [], createdDate: "2026-10-25", sections: { log: [], history: [] } } as Task;
		const patches: SchemaTaskWrite[] = [];
		apiClient.patchSchemaTask = async (_id, patch) => { patches.push(patch); return task; };
		root = createRoot(container);
		await act(async () => { root?.render(<ThemeProvider><SchemaProvider initialSchema={schema}><TaskDetailsModal task={task} isOpen onClose={() => {}} /></SchemaProvider></ThemeProvider>); });
		const author = container.querySelector<HTMLSelectElement>('select[aria-label="Update author"]');
		expect(author?.value).toBe("@alice");
		const date = container.querySelector<HTMLInputElement>('input[aria-label="Update date"]');
		const body = container.querySelector<HTMLInputElement>('input[aria-label="New update"]');
		await act(async () => { if (body) setNativeInputValue(body, "Reviewed by Alice"); });
		await act(async () => { container.querySelector<HTMLButtonElement>('button[type="submit"]')?.click(); });
		expect(patches).toEqual([{ update: { section: "log", body: "Reviewed by Alice", author: "@alice", date: date?.value } }]);
	});

	it("keeps automatic entries out of Updates and shows History separately", async () => {
		const container = setupDom();
		const schema = structuredClone(getDefaultTaskSchema());
		schema.users = [{ handle: "@alice", name: "Alice", default: true }];
		const task = {
			id: "TASK-4", title: "History task", status: "To Do", assignee: [], labels: [], dependencies: [], createdDate: "2026-10-25",
			sections: {
				log: [{ author: "@alice", date: "2026-11-10", createdAt: "2026-11-15T01:00:00.000Z", body: "Business update" }],
				history: [{ author: "@alice", date: "2026-11-15", createdAt: "2026-11-15T00:00:00.000Z", auto: true, event: "updated", body: "Status: To Do → In Progress" }],
			},
		} as Task;
		root = createRoot(container);
		await act(async () => { root?.render(<ThemeProvider><SchemaProvider initialSchema={schema}><TaskDetailsModal task={task} isOpen onClose={() => {}} /></SchemaProvider></ThemeProvider>); });
		const updates = container.querySelector('[aria-label="Updates"]');
		expect(updates?.textContent).toContain("Business update");
		expect(updates?.textContent).not.toContain("Status: To Do");
		const history = container.querySelector('[aria-label="History"]');
		expect(history?.textContent).toContain("1 change");
		expect(history?.textContent).toContain("Status: To Do");
	});

	it("groups automatic changes from one minute into one History count", async () => {
		const container = setupDom();
		const schema = structuredClone(getDefaultTaskSchema());
		const task = {
			id: "TASK-5", title: "History grouping", status: "To Do", assignee: [], labels: [], dependencies: [], createdDate: "2026-10-25",
			sections: { history: [
				{ author: "System", date: "2026-11-15", createdAt: "2026-11-15T01:23:10Z", auto: true, event: "updated", body: "Release items: checked #1" },
				{ author: "System", date: "2026-11-15", createdAt: "2026-11-15T01:23:40Z", auto: true, event: "updated", body: "Release items: checked #2" },
				{ author: "System", date: "2026-11-15", createdAt: "2026-11-15T01:24:00Z", auto: true, event: "updated", body: "Status: To Do → Done" },
			] },
		} as Task;
		root = createRoot(container);
		await act(async () => { root?.render(<ThemeProvider><SchemaProvider initialSchema={schema}><TaskDetailsModal task={task} isOpen onClose={() => {}} /></SchemaProvider></ThemeProvider>); });
		const history = container.querySelector('[aria-label="History"]');
		expect(history?.querySelectorAll("details")).toHaveLength(2);
		expect(history?.querySelector("details:last-of-type summary")?.textContent).toContain("2 changes");
		expect(history?.textContent).toContain("Release items: checked #1");
		expect(history?.textContent).toContain("Release items: checked #2");
		expect(history?.querySelector("summary")?.textContent).not.toContain("System");
	});

	it("passes a saved checklist task to its focused update callback", async () => {
		const container = setupDom();
		const schema = structuredClone(getDefaultTaskSchema());
		const task = {
			id: "TASK-6", title: "Checklist", status: "To Do", assignee: [], labels: [], dependencies: [], createdDate: "2026-10-25",
			sections: { acceptance: [{ index: 1, text: "Ready", checked: false }], history: [] },
		} as Task;
		const saved = { ...task, sections: { ...task.sections, acceptance: [{ index: 1, text: "Ready", checked: true }] } } as Task;
		const focused: Task[] = [];
		let fullRefreshes = 0;
		apiClient.patchSchemaTask = async () => saved;
		root = createRoot(container);
		await act(async () => { root?.render(<ThemeProvider><SchemaProvider initialSchema={schema}><TaskDetailsModal task={task} isOpen onClose={() => {}} onSaved={() => { fullRefreshes++; }} onChecklistSaved={(value) => { focused.push(value); }} /></SchemaProvider></ThemeProvider>); });
		const acceptance = Array.from(container.querySelectorAll("section")).find((item) => item.querySelector("h2")?.textContent?.startsWith("Acceptance Criteria"));
		const checkbox = acceptance?.querySelector<HTMLInputElement>('input[type="checkbox"]');
		await act(async () => { checkbox?.click(); });
		expect(focused).toEqual([saved]);
		expect(fullRefreshes).toBe(0);
	});
});
