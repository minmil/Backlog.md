import { act, type ReactNode, useState } from "react";
import { FilterSlotContext } from "../web/components/TaskFilterControls.tsx";

/** The top bar's Filter button place, as Layout provides it, so a view rendered on its own shows its Filter button. */
export function FilterTopBar({ children }: { children: ReactNode }) {
	const [slot, setSlot] = useState<HTMLElement | null>(null);
	return (
		<>
			<div data-testid="top-bar" ref={setSlot} />
			<FilterSlotContext.Provider value={slot}>{children}</FilterSlotContext.Provider>
		</>
	);
}

const byText = <T extends Element>(elements: Iterable<T>, text: string): T | undefined =>
	Array.from(elements).find((element) => element.textContent?.trim().startsWith(text));

/** Drives the Filter button, its panel, the value lists and the pills the way a person would. */
export const filterControls = {
	button: () => document.querySelector<HTMLButtonElement>("[data-testid='top-bar'] button[aria-haspopup]"),
	dialog: () => document.querySelector<HTMLElement>("[role='dialog']"),
	fields: () => Array.from(document.querySelectorAll("[aria-label='Filter fields'] button"), (button) => button.textContent ?? ""),
	values: () => Array.from(document.querySelectorAll("[role='dialog'] [role='group'][aria-label$=' values'] [role='checkbox']"), (row) => row.textContent ?? ""),
	checked: () => Array.from(document.querySelectorAll("[role='dialog'] [aria-label$=' values'] [aria-checked='true']"), (row) => row.textContent ?? ""),
	pills: () => Array.from(document.querySelectorAll("[aria-label='Filters in use'] > span"), (pill) => pill.textContent ?? ""),
	resetLink: () => byText(document.querySelectorAll("button"), "Reset filters"),
	async click(element: Element | null | undefined) {
		if (!element) throw new Error("Nothing to click");
		await act(async () => element.dispatchEvent(new window.MouseEvent("click", { bubbles: true })));
	},
	async key(key: string, target: Element | null = document.activeElement) {
		if (!target) throw new Error("Nothing has focus");
		await act(async () => target.dispatchEvent(new window.KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })));
	},
	async open() {
		await filterControls.click(filterControls.button());
	},
	async field(name: string) {
		await filterControls.click(byText(document.querySelectorAll("[aria-label='Filter fields'] button"), name));
	},
	async tick(...names: string[]) {
		for (const name of names)
			await filterControls.click(byText(document.querySelectorAll("[role='dialog'] [aria-label$=' values'] [role='checkbox']"), name));
	},
	async condition(which: "is" | "is not") {
		const buttons = document.querySelectorAll("[role='dialog'] button[aria-pressed]");
		await filterControls.click(Array.from(buttons).find((button) => button.textContent === which));
	},
	async openPill(text: string) {
		await filterControls.click(byText(document.querySelectorAll("[aria-label='Filters in use'] button[aria-haspopup]"), text));
	},
	async removePill(field: string) {
		await filterControls.click(document.querySelector(`[aria-label='Remove the ${field} filter']`));
	},
	async reset() {
		await filterControls.click(filterControls.resetLink());
	},
	async close() {
		await filterControls.key("Escape", document.activeElement ?? filterControls.dialog());
	},
};
