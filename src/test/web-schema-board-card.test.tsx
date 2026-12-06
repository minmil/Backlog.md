import { describe, expect, it } from "bun:test";
import { renderToString } from "react-dom/server";
import { JSDOM } from "jsdom";
import { getDefaultTaskSchema } from "../schema/default-schema.ts";
import type { Task } from "../types/index.ts";
import TaskCard from "../web/components/TaskCard.tsx";
import { SchemaProvider } from "../web/components/schema/SchemaProvider.tsx";

describe("schema board card", () => {
	it("renders configured custom fields in card order", () => {
		const schema = structuredClone(getDefaultTaskSchema());
		schema.fields.side = { type: "enum", label: "Side", values: ["Buyer", "Seller"] };
		schema.fields.estimate = { type: "number", label: "Estimate" };
		schema.ui.board.card_fields = ["side", "type", "estimate", "created_date"];
		const task = {
			id: "TASK-1", title: "Configurable card", status: "To Do", assignee: [], labels: [], dependencies: [],
			createdDate: "2026-10-25", type: "bug", priority: "high", fieldValues: { side: "Buyer", estimate: 5 },
		} satisfies Task;
		const html = renderToString(<SchemaProvider initialSchema={schema}><TaskCard task={task} onUpdate={() => {}} onEdit={() => {}} /></SchemaProvider>);
		expect(html.indexOf('data-field="side"')).toBeLessThan(html.indexOf('data-field="type"'));
		expect(html).toContain("Estimate: ");
		expect(html).toContain(">5<");
		expect(html).not.toContain('data-field="priority"');
	});

	it("shows a sequence reference only when the card layout includes it", () => {
		const schema = structuredClone(getDefaultTaskSchema());
		schema.fields.client_ref = { type: "sequence", scope: "project", prefixes: { "Client 1": "C1" }, pad: 3 };
		const task = { id: "TASK-1", title: "Client task", status: "To Do", assignee: [], labels: [], dependencies: [], createdDate: "2026-10-25", fieldValues: { client_ref: "C1-007" } } satisfies Task;
		const omitted = renderToString(<SchemaProvider initialSchema={schema}><TaskCard task={task} onUpdate={() => {}} onEdit={() => {}} /></SchemaProvider>);
		expect(omitted).not.toContain('data-field="client_ref"');
		schema.ui.board.card_fields = ["client_ref", ...schema.ui.board.card_fields];
		const html = renderToString(<SchemaProvider initialSchema={schema}><TaskCard task={task} onUpdate={() => {}} onEdit={() => {}} /></SchemaProvider>);
		expect(html).toContain('data-field="client_ref"');
		expect(html).toContain("C1-007");
	});

	it("shows a configured sequence beside the internal ID and only once", () => {
		const schema = structuredClone(getDefaultTaskSchema());
		schema.fields.external_ticket = { type: "sequence", label: "Client ticket", scope: "status", prefixes: { "To Do": "TD", "In Progress": "IP", Done: "DN" }, pad: 3 };
		schema.ui.board.card_id_field = "external_ticket";
		schema.ui.board.card_fields = ["external_ticket", ...schema.ui.board.card_fields];
		const task = {
			id: "TASK-1", title: "Client task", status: "To Do", assignee: [], labels: [], dependencies: [],
			createdDate: "2026-10-25", type: "bug", fieldValues: { external_ticket: "CLIENT-123" },
		} satisfies Task;
		const render = (value: Task) => renderToString(<SchemaProvider initialSchema={schema}><TaskCard task={value} onUpdate={() => {}} onEdit={() => {}} subtaskProgress={{ completed: 1, total: 2 }} /></SchemaProvider>);
		const html = render(task);
		expect(html).toContain("T-1");
		expect(html).toContain('title="Client ticket: CLIENT-123"');
		expect(html.match(/data-field="external_ticket"/g)).toHaveLength(1);
		expect(html.indexOf('data-field="external_ticket"')).toBeLessThan(html.indexOf('aria-label="Subtask progress"'));
		expect(html.indexOf('data-field="external_ticket"')).toBeLessThan(html.indexOf('data-field="type"'));
		const document = new JSDOM(html).window.document;
		const reference = document.querySelector('[data-field="external_ticket"]');
		expect(reference?.previousElementSibling?.className).toContain("after:h-3");
		expect(reference?.parentElement?.textContent).not.toContain("|");
		const withoutReference = new JSDOM(render({ ...task, fieldValues: {} })).window.document;
		expect(withoutReference.querySelector('[data-field="external_ticket"]')).toBeNull();
		expect(withoutReference.querySelector(".after\\:h-3")).toBeNull();
	});

	it("shows the owner by name unless the board is set to initials", () => {
		const schema = structuredClone(getDefaultTaskSchema());
		schema.users = [{ handle: "@yuqian", name: "Yuqian Huang", initials: "YQ", default: true }, { handle: "@maho", name: "Maho Yoneda" }];
		const task = { id: "TASK-1", title: "Owned task", status: "To Do", assignee: ["@yuqian", "@maho"], labels: [], dependencies: [], createdDate: "2026-10-25" } satisfies Task;
		const chips = () => new JSDOM(renderToString(<SchemaProvider initialSchema={schema}><TaskCard task={task} onUpdate={() => {}} onEdit={() => {}} /></SchemaProvider>)).window.document.querySelectorAll("[data-user-chip]");
		const names = chips();
		expect(names).toHaveLength(1);
		expect(names[0]?.textContent).toBe("Yuqian Huang");
		expect(names[0]?.parentElement?.textContent).toContain("+1");
		schema.ui.board.user_display = "initials";
		expect(chips()[0]?.querySelector('[aria-hidden="true"]')?.textContent).toBe("YQ");
	});
});
