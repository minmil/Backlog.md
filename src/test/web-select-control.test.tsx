import { describe, expect, it } from "bun:test";
import { JSDOM } from "jsdom";
import type React from "react";
import { act } from "react";
import { createRoot } from "react-dom/client";
import LabelFilterDropdown from "../web/components/LabelFilterDropdown.tsx";
import SelectControl from "../web/components/SelectControl.tsx";

const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost" });
globalThis.window = dom.window as unknown as Window & typeof globalThis;
globalThis.document = dom.window.document;
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe("shared select control", () => {
	it("uses one padded trigger and rounded option menu for a selected value", async () => {
		const container = document.createElement("div");
		document.body.append(container);
		const root = createRoot(container);
		let selected = "";
		await act(async () => {
			root.render(<SelectControl value="a" aria-label="Project" onChange={(event) => { selected = event.target.value; }}>
				<option value="a">Alpha</option>
				<option value="b">Beta</option>
			</SelectControl>);
		});
		const trigger = container.querySelector<HTMLButtonElement>('button[aria-label="Project"]');
		expect(trigger?.className).toContain("pr-10");
		await act(async () => { trigger?.click(); });
		const menu = document.querySelector<HTMLElement>('[role="listbox"]');
		expect(menu?.parentElement?.className).toContain("rounded-xl");
		await act(async () => { menu?.querySelector<HTMLElement>('[role="option"][data-value="b"]')?.click(); });
		expect(selected).toBe("b");
		expect(document.querySelector('[role="listbox"]')).toBeNull();
		await act(async () => { root.unmount(); });
		container.remove();
	});
});

describe("shared dropdown search", () => {
	const type = (input: HTMLInputElement, text: string) => act(async () => {
		Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")?.set?.call(input, text);
		input.dispatchEvent(new window.Event("input", { bubbles: true }));
	});
	const key = (target: Element | null, name: string) => act(async () => { target?.dispatchEvent(new window.KeyboardEvent("keydown", { key: name, bubbles: true })); });
	const render = async (element: React.ReactElement) => {
		const container = document.createElement("div");
		document.body.append(container);
		const root = createRoot(container);
		await act(async () => { root.render(element); });
		return { container, unmount: async () => { await act(async () => { root.unmount(); }); container.remove(); } };
	};
	const clients = ["Acme Bank", "Acme Securities", "Blue Trust", "Cedar Capital", "Delta Funds", "Evergreen", "Fjord Partners", "Granite", "Harbor Life"];

	it("adds a search box to menus with more than eight options and narrows by every typed word", async () => {
		let selected = "";
		const view = await render(<SelectControl value="" aria-label="Client" onChange={(event) => { selected = event.target.value; }}>
			<option value="">All clients</option>
			{clients.map((client) => <option key={client} value={client}>{client}</option>)}
		</SelectControl>);
		await act(async () => { view.container.querySelector<HTMLButtonElement>('button[aria-label="Client"]')?.click(); });
		const search = document.querySelector<HTMLInputElement>('input[role="combobox"]');
		expect(search).toBeTruthy();
		expect(document.activeElement).toBe(search);
		await type(search as HTMLInputElement, "sec acme");
		expect([...document.querySelectorAll<HTMLElement>('[role="option"]')].map((row) => row.dataset.value)).toEqual(["Acme Securities"]);
		await key(search, "Enter");
		expect(selected).toBe("Acme Securities");
		await view.unmount();
	});

	it("places the menu before focus moves into it and keeps that focus from scrolling the page", async () => {
		const view = await render(<SelectControl value="" aria-label="Client" onChange={() => {}}>
			<option value="">All clients</option>
			{clients.map((client) => <option key={client} value={client}>{client}</option>)}
		</SelectControl>);
		// An unplaced menu sits in the page flow at the end of the body, where taking focus scrolls the page down to it.
		const focused: { position: string; preventScroll?: boolean }[] = [];
		const focus = window.HTMLInputElement.prototype.focus;
		window.HTMLInputElement.prototype.focus = function (this: HTMLInputElement, options?: FocusOptions) {
			focused.push({ position: this.closest<HTMLElement>("body > div")?.style.position ?? "", preventScroll: options?.preventScroll });
			focus.call(this, options);
		};
		try {
			await act(async () => { view.container.querySelector<HTMLButtonElement>('button[aria-label="Client"]')?.click(); });
		} finally {
			window.HTMLInputElement.prototype.focus = focus;
		}
		expect(focused).toEqual([{ position: "fixed", preventScroll: true }]);
		await view.unmount();
	});

	it("keeps short menus without a search box and picks with the arrow keys and Enter", async () => {
		let selected = "";
		const view = await render(<SelectControl value="a" aria-label="Project" onChange={(event) => { selected = event.target.value; }}>
			<option value="a">Alpha</option>
			<option value="b">Beta</option>
		</SelectControl>);
		const trigger = view.container.querySelector<HTMLButtonElement>('button[aria-label="Project"]');
		await key(trigger, "ArrowDown");
		expect(document.querySelector('[role="listbox"]')).toBeTruthy();
		expect(document.querySelector('input[role="combobox"]')).toBeNull();
		await key(trigger, "ArrowDown");
		expect(document.getElementById(trigger?.getAttribute("aria-activedescendant") ?? "")?.dataset.value).toBe("b");
		await key(trigger, "Enter");
		expect(selected).toBe("b");
		expect(document.querySelector('[role="listbox"]')).toBeNull();
		await view.unmount();
	});

	it("gives a long multiple-choice filter the same search box", async () => {
		const view = await render(<LabelFilterDropdown availableLabels={clients} selectedLabels={[]} onChange={() => {}} menuId="clients-menu" label="Clients" />);
		await act(async () => { view.container.querySelector<HTMLButtonElement>("button[aria-controls='clients-menu']")?.click(); });
		const search = view.container.querySelector<HTMLInputElement>("#clients-menu input[type='text']");
		expect(search).toBeTruthy();
		await type(search as HTMLInputElement, "acme");
		expect([...view.container.querySelectorAll("#clients-menu label span")].map((label) => label.textContent)).toEqual(["Acme Bank", "Acme Securities"]);
		await view.unmount();

		const short = await render(<LabelFilterDropdown availableLabels={clients.slice(0, 3)} selectedLabels={[]} onChange={() => {}} menuId="short-menu" />);
		await act(async () => { short.container.querySelector<HTMLButtonElement>("button[aria-controls='short-menu']")?.click(); });
		expect(short.container.querySelector("#short-menu input[type='text']")).toBeNull();
		await short.unmount();
	});
});
