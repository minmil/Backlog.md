import { type RefObject, useEffect, useState } from "react";

const MIN_COLUMN_WIDTH_PX = 48;
const KEYBOARD_STEP_PX = 16;

/**
 * Keeps horizontally scrolling elements (header, body, scrollbar) at the same scrollLeft. Writing an element's
 * scrollLeft fires its own scroll event a frame later; that echo is recognised by the value written and ignored, so
 * it cannot pull the element the user is scrolling back to an older position.
 */
export function useSyncedHorizontalScroll(refs: Array<RefObject<HTMLElement | null>>, deps: unknown[]): void {
	// biome-ignore lint/correctness/useExhaustiveDependencies: the refs are stable; deps say when the elements change
	useEffect(() => {
		const elements = refs.map((ref) => ref.current).filter((element): element is HTMLElement => Boolean(element));
		const written = new Map<HTMLElement, number>();
		const removers = elements.map((source) => {
			const onScroll = () => {
				const left = source.scrollLeft;
				if (written.get(source) === left) {
					written.delete(source);
					return;
				}
				for (const target of elements) {
					if (target === source || target.scrollLeft === left) continue;
					target.scrollLeft = left;
					written.set(target, target.scrollLeft);
				}
			};
			source.addEventListener("scroll", onScroll, { passive: true });
			return () => source.removeEventListener("scroll", onScroll);
		});
		return () => {
			for (const remove of removers) remove();
		};
	}, deps);
}

function readWidths(storageKey: string): Record<string, number> {
	try {
		const parsed: unknown = JSON.parse(localStorage.getItem(storageKey) ?? "{}");
		if (!parsed || typeof parsed !== "object") return {};
		return Object.fromEntries(
			Object.entries(parsed).filter((entry): entry is [string, number] => typeof entry[1] === "number" && Number.isFinite(entry[1]) && entry[1] >= MIN_COLUMN_WIDTH_PX),
		);
	} catch {
		return {};
	}
}

/** Column widths the viewer has dragged, in pixels by column key, remembered in this browser. */
export function useColumnWidths(storageKey: string) {
	const [widths, setWidths] = useState(() => readWidths(storageKey));
	useEffect(() => {
		try {
			if (Object.keys(widths).length) localStorage.setItem(storageKey, JSON.stringify(widths));
			else localStorage.removeItem(storageKey);
		} catch {
			// Storage can be unavailable (private mode, quota); widths then last for this page only.
		}
	}, [storageKey, widths]);
	const setWidth = (key: string, width: number) => {
		const next = Math.max(MIN_COLUMN_WIDTH_PX, Math.round(width));
		setWidths((current) => (current[key] === next ? current : { ...current, [key]: next }));
	};
	const resetWidth = (key: string) =>
		setWidths((current) => {
			if (!(key in current)) return current;
			const { [key]: _removed, ...rest } = current;
			return rest;
		});
	return { widths, setWidth, resetWidth };
}

/** Drag handle on a header cell's right edge: drag or arrow keys resize the column, double-click restores its default. */
export function ColumnResizeHandle({ label, divider = true, onResize, onReset }: { label: string; divider?: boolean; onResize: (width: number) => void; onReset: () => void }) {
	const cellWidth = (handle: HTMLElement) => handle.parentElement?.getBoundingClientRect().width ?? 0;
	return (
		// biome-ignore lint/a11y/useSemanticElements: a focusable separator is the ARIA pattern for a resize handle
		<span
			role="separator"
			aria-orientation="vertical"
			aria-label={`Resize ${label} column`}
			tabIndex={0}
			className={`absolute inset-y-0 -right-1 z-10 w-2 cursor-col-resize touch-none select-none outline-none after:absolute after:inset-y-2 after:left-1/2 after:w-px after:-translate-x-1/2 hover:after:bg-blue-500 focus-visible:after:bg-blue-500 ${divider ? "after:bg-gray-200 dark:after:bg-gray-600" : ""}`}
			onClick={(event) => event.stopPropagation()}
			onDoubleClick={(event) => {
				event.stopPropagation();
				onReset();
			}}
			onKeyDown={(event) => {
				if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
				event.preventDefault();
				onResize(cellWidth(event.currentTarget) + (event.key === "ArrowRight" ? KEYBOARD_STEP_PX : -KEYBOARD_STEP_PX));
			}}
			onPointerDown={(event) => {
				if (event.button !== 0) return;
				event.preventDefault();
				event.stopPropagation();
				const handle = event.currentTarget;
				const startX = event.clientX;
				const startWidth = cellWidth(handle);
				handle.setPointerCapture?.(event.pointerId);
				const move = (moveEvent: PointerEvent) => onResize(startWidth + moveEvent.clientX - startX);
				const end = () => {
					handle.removeEventListener("pointermove", move);
					handle.removeEventListener("pointerup", end);
					handle.removeEventListener("pointercancel", end);
				};
				handle.addEventListener("pointermove", move);
				handle.addEventListener("pointerup", end);
				handle.addEventListener("pointercancel", end);
			}}
		/>
	);
}
