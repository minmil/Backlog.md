import React, { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";

type Props = Omit<React.SelectHTMLAttributes<HTMLSelectElement>, "className"> & {
	minWidthClass?: string;
	className?: string;
	fieldLabel?: string;
	triggerClassName?: string;
	chevronClassName?: string;
	/** `ghost` reads as quiet inline text ("Alex Morgan ▾") for compact rows; `field` is the bordered form control. */
	variant?: "field" | "ghost";
};

export const SELECT_TRIGGER_CLASS = "h-10 appearance-none rounded-lg border border-gray-300 bg-white py-2 pl-3 pr-10 text-left text-sm text-gray-900 transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-stone-500 disabled:opacity-60 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100 dark:focus:ring-stone-400";
/** Quiet inline trigger, shared by ghost selects and other compact pickers that sit in a row of text. */
export const GHOST_TRIGGER_CLASS = "inline-flex h-[30px] items-center gap-1 rounded-md px-2.5 text-xs text-gray-500 hover:bg-gray-100 hover:text-gray-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:text-gray-400 dark:hover:bg-white/5 dark:hover:text-gray-100";
export const MENU_SURFACE_CLASS = "z-50 rounded-xl border border-gray-200 bg-white shadow-xl ring-1 ring-black/5 dark:border-gray-600 dark:bg-gray-800 dark:ring-white/5";
export const SELECT_MENU_CLASS = `${MENU_SURFACE_CLASS} max-h-64 overflow-y-auto p-1.5`;
/** A menu with a search box above its scrolling list. */
export const SEARCH_MENU_CLASS = `${MENU_SURFACE_CLASS} flex flex-col overflow-hidden`;
export const SELECT_OPTION_CLASS = "w-full rounded-lg px-3 py-2 text-left text-sm text-gray-800 transition-colors hover:bg-blue-50 focus:bg-blue-50 focus:outline-none dark:text-gray-100 dark:hover:bg-gray-700 dark:focus:bg-gray-700";
/** Menus with more choices than this get a search box. */
export const SEARCH_MIN_OPTIONS = 8;

export function SelectChevron({ className = "" }: { className?: string }): React.ReactElement {
	return <svg aria-hidden="true" className={`pointer-events-none absolute right-4 top-1/2 h-3 w-3 -translate-y-1/2 text-gray-500 dark:text-gray-400 ${className}`} viewBox="0 0 12 12" fill="none"><path d="M2 4 6 8 10 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}

/** True when every word of the query appears in the text, in any order and case. */
export const matchesQuery = (text: string, query: string): boolean => {
	const haystack = text.toLowerCase();
	return query.toLowerCase().split(/\s+/).filter(Boolean).every((word) => haystack.includes(word));
};

/** The search box at the top of a long menu. */
export function MenuSearch({ inputRef, ...props }: React.InputHTMLAttributes<HTMLInputElement> & { inputRef?: React.Ref<HTMLInputElement> }): React.ReactElement {
	return <input ref={inputRef} type="text" autoComplete="off" placeholder="Search" {...props} className="w-full shrink-0 border-b border-gray-200 bg-transparent px-3 py-2.5 text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none dark:border-gray-600 dark:text-gray-100 dark:placeholder:text-gray-500" />;
}

/**
 * Places a menu rendered in a portal under its trigger, or above it when there is no room below, keeps it there while
 * the page scrolls or resizes, and closes it on a press outside both. The caller runs `place` as it opens the menu, so
 * the menu's first render is already in position: unplaced, it would sit in the page flow at the end of the body,
 * where focusing it scrolls the page. `align: "end"` lines the menu's right edge up with the trigger's.
 */
export function useAnchoredMenu(
	open: boolean,
	setOpen: (open: boolean) => void,
	triggerRef: React.RefObject<HTMLElement | null>,
	menuRef: React.RefObject<HTMLElement | null>,
	{ minWidth, height, align = "start" }: { minWidth: number; height: number; align?: "start" | "end" },
): { style: React.CSSProperties; place: () => void } {
	const [style, setStyle] = useState<React.CSSProperties>({});
	const place = () => {
		const rect = triggerRef.current?.getBoundingClientRect();
		if (!rect) return;
		const below = window.innerHeight - rect.bottom >= height || rect.top < height;
		const width = Math.min(Math.max(rect.width, minWidth), window.innerWidth - 16);
		const left = align === "end" ? rect.right - width : rect.left;
		setStyle({ position: "fixed", left: Math.max(8, Math.min(left, window.innerWidth - width - 8)), top: below ? rect.bottom + 6 : undefined, bottom: below ? undefined : window.innerHeight - rect.top + 6, width });
	};
	// biome-ignore lint/correctness/useExhaustiveDependencies: refs and sizes are fixed while a menu is open
	useEffect(() => {
		if (!open) return;
		const closeOutside = (event: MouseEvent) => {
			const target = event.target as Node;
			if (!triggerRef.current?.contains(target) && !menuRef.current?.contains(target)) setOpen(false);
		};
		window.addEventListener("resize", place);
		window.addEventListener("scroll", place, true);
		document.addEventListener("mousedown", closeOutside);
		return () => { window.removeEventListener("resize", place); window.removeEventListener("scroll", place, true); document.removeEventListener("mousedown", closeOutside); };
	}, [open]);
	return { style, place };
}

export interface PickerRow {
	/** Exposed as `data-value`. */
	value?: string;
	/** What search matches, and the row as shown when there is no `content`. */
	text: string;
	content?: React.ReactNode;
	selected?: boolean;
	disabled?: boolean;
	/** Leaves the menu open after picking, for a row that reveals more rows. */
	keepOpen?: boolean;
	onPick: () => void;
}
export interface PickerGroup { title?: string; rows: PickerRow[] }

/**
 * The one single-choice dropdown behind every select in the app: a trigger, a menu placed beside it, and the keyboard.
 * Arrow keys move through the rows, Enter picks, Escape and Tab close. With a search box, which a menu gets when it has
 * more than SEARCH_MIN_OPTIONS rows unless `search` says otherwise, focus moves into the box and typing narrows the rows.
 * The caller renders the trigger with `triggerProps` and places `menu` beside it.
 */
export function usePicker({ label, groups, search, placeholder = "Search", minWidth = 180 }: {
	label?: string;
	/** The rows for a search; called with "" for the full menu. */
	groups: (query: string) => PickerGroup[];
	search?: boolean;
	placeholder?: string;
	minWidth?: number;
}) {
	const [open, setOpen] = useState(false);
	const [query, setQuery] = useState("");
	const [active, setActive] = useState(0);
	const triggerRef = useRef<HTMLButtonElement>(null);
	const menuRef = useRef<HTMLDivElement>(null);
	const inputRef = useRef<HTMLInputElement>(null);
	const listId = useId();
	const full = groups("");
	const searchable = search ?? full.reduce((count, group) => count + group.rows.length, 0) > SEARCH_MIN_OPTIONS;
	const shown = (open && query ? groups(query) : full).filter((group) => group.rows.length > 0);
	const rows = shown.flatMap((group) => group.rows);
	const optionId = (index: number) => `${listId}-${index}`;
	const { style: menuStyle, place } = useAnchoredMenu(open, setOpen, triggerRef, menuRef, { minWidth, height: searchable ? 340 : 270 });

	const openMenu = (initialQuery = "") => {
		setQuery(initialQuery);
		setActive(initialQuery ? 0 : Math.max(0, full.flatMap((group) => group.rows).findIndex((row) => row.selected)));
		place();
		setOpen(true);
	};
	const close = () => {
		setOpen(false);
		triggerRef.current?.focus();
	};
	const activate = (row: PickerRow | undefined) => {
		if (!row || row.disabled) return;
		row.onPick();
		if (!row.keepOpen) close();
	};
	/** Keys for the open menu, from its search box or, without one, from the trigger. */
	const onMenuKey = (event: React.KeyboardEvent) => {
		if (event.key === "ArrowDown" || event.key === "ArrowUp") {
			event.preventDefault();
			if (rows.length > 0) setActive((index) => (index + (event.key === "ArrowDown" ? 1 : -1) + rows.length) % rows.length);
		} else if (event.key === "Enter" || (event.key === " " && !searchable)) {
			event.preventDefault();
			activate(rows[active]);
		} else if (event.key === "Escape") {
			event.preventDefault();
			close();
		}
	};
	const onTriggerKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
		if (open) {
			if (event.key === "Tab") setOpen(false);
			else onMenuKey(event);
		} else if (["ArrowDown", "ArrowUp", "Enter", " "].includes(event.key)) {
			event.preventDefault();
			openMenu();
		} else if (searchable && event.key.length === 1 && !event.metaKey && !event.ctrlKey && !event.altKey) {
			event.preventDefault();
			openMenu(event.key);
		}
	};

	useEffect(() => {
		if (!open || !searchable) return;
		inputRef.current?.focus({ preventScroll: true });
		// A dialog's focus trap sends Tab from outside it to its first field; return to the trigger first so Tab moves on from here.
		const onTab = (event: KeyboardEvent) => {
			if (event.key !== "Tab" || !menuRef.current?.contains(document.activeElement)) return;
			setOpen(false);
			triggerRef.current?.focus();
		};
		window.addEventListener("keydown", onTab, true);
		return () => window.removeEventListener("keydown", onTab, true);
	}, [open, searchable]);
	useEffect(() => {
		if (open) document.getElementById(`${listId}-${active}`)?.scrollIntoView?.({ block: "nearest" });
	}, [open, active, listId]);

	const triggerProps = {
		ref: triggerRef,
		type: "button" as const,
		"aria-label": label,
		"aria-haspopup": "listbox" as const,
		"aria-expanded": open,
		"aria-controls": open ? listId : undefined,
		"aria-activedescendant": open && !searchable && rows[active] ? optionId(active) : undefined,
		onClick: () => (open ? setOpen(false) : openMenu()),
		onKeyDown: onTriggerKeyDown,
	};
	const renderRow = (row: PickerRow) => {
		const index = rows.indexOf(row);
		return <button key={index} id={optionId(index)} type="button" role="option" data-value={row.value} aria-selected={Boolean(row.selected)} disabled={row.disabled} onMouseEnter={() => setActive(index)} onMouseDown={(event) => event.preventDefault()} onClick={() => activate(row)} className={`${SELECT_OPTION_CLASS} ${index === active ? "bg-blue-50 dark:bg-gray-700" : ""} ${row.selected ? "font-medium text-blue-700 dark:text-blue-300" : ""}`}>{row.content ?? row.text}</button>;
	};
	const menu = open ? createPortal(<div ref={menuRef} className={SEARCH_MENU_CLASS} style={menuStyle}>
		{searchable ? <MenuSearch inputRef={inputRef} role="combobox" placeholder={placeholder} aria-expanded="true" aria-controls={listId} aria-activedescendant={rows[active] ? optionId(active) : undefined} value={query} onChange={(event) => { setQuery(event.target.value); setActive(0); }} onKeyDown={onMenuKey} /> : null}
		<div id={listId} role="listbox" aria-label={label} className="max-h-72 overflow-y-auto p-1.5">
			{rows.length === 0 ? <p className="px-3 py-2 text-sm text-gray-500 dark:text-gray-400">{query ? "Nothing matches" : "Nothing to choose"}</p> : shown.map((group, groupIndex) => <div key={group.title ?? `group-${groupIndex}`} role="group" aria-label={group.title}>
				{group.title ? <div aria-hidden="true" className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">{group.title}</div> : null}
				{group.rows.map(renderRow)}
			</div>)}
		</div>
	</div>, document.body) : null;
	return { open, openMenu, triggerRef, triggerProps, menu };
}

/** A real select behind a picker's trigger, so labels, forms and scripts that drive a select keep working. */
export function HiddenSelect({ picker, ...props }: React.SelectHTMLAttributes<HTMLSelectElement> & { picker: Pick<ReturnType<typeof usePicker>, "triggerRef" | "openMenu"> }): React.ReactElement {
	return <select {...props} tabIndex={-1} aria-hidden="true" className="pointer-events-none absolute h-px w-px opacity-0" onFocus={() => { picker.triggerRef.current?.focus(); picker.openMenu(); }} />;
}

/** Text of an option, for search: its string children, or its value. */
const optionText = (option: React.ReactElement<React.OptionHTMLAttributes<HTMLOptionElement>>, value: string): string =>
	React.Children.toArray(option.props.children).filter((child) => typeof child === "string" || typeof child === "number").join("") || value;

/** Shared select treatment over `<option>` children. The hidden select keeps form and keyboard integrations working. */
export default function SelectControl({ minWidthClass = "min-w-[140px]", className = "", fieldLabel, triggerClassName = "", chevronClassName = "", variant = "field", children, value, onChange, disabled, id, ...props }: Props): React.ReactElement {
	const options = React.Children.toArray(children).filter((child): child is React.ReactElement<React.OptionHTMLAttributes<HTMLOptionElement>> => React.isValidElement(child) && child.type === "option");
	const current = String(value ?? "");
	const valueOf = (option: (typeof options)[number]) => String(option.props.value ?? option.props.children);
	const selected = options.find((option) => valueOf(option) === current);
	const picker = usePicker({
		label: props["aria-label"],
		groups: (query) => [{
			rows: options.filter((option) => matchesQuery(optionText(option, valueOf(option)), query)).map((option) => {
				const optionValue = valueOf(option);
				return { value: optionValue, text: optionText(option, optionValue), content: option.props.children, selected: optionValue === current, disabled: option.props.disabled, onPick: () => onChange?.({ target: { value: optionValue } } as React.ChangeEvent<HTMLSelectElement>) };
			}),
		}],
	});

	return <span className={`relative inline-flex ${className}`}>
		<HiddenSelect picker={picker} id={id} {...props} value={value} onChange={onChange} disabled={disabled}>{children}</HiddenSelect>
		<button {...picker.triggerProps} aria-invalid={props["aria-invalid"]} aria-describedby={props["aria-describedby"]} disabled={disabled} className={variant === "ghost" ? `${GHOST_TRIGGER_CLASS} max-w-[12rem] ${triggerClassName}` : `${minWidthClass} ${SELECT_TRIGGER_CLASS} ${triggerClassName}`}>
			<span className="block truncate">{fieldLabel ? <strong className="mr-2 font-medium">{fieldLabel}</strong> : null}{selected?.props.children ?? ""}</span>
			{variant === "ghost" ? <span aria-hidden="true">▾</span> : null}
		</button>
		{variant === "ghost" ? null : <SelectChevron className={chevronClassName} />}
		{picker.menu}
	</span>;
}
