import type React from "react";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { OVERDUE, type TaskFilter } from "../../utils/task-filters.ts";
import type { TaskFilterState } from "../hooks/useTaskFilters.ts";
import SegmentedControl from "./SegmentedControl.tsx";
import { MENU_SURFACE_CLASS, MenuSearch, matchesQuery, SEARCH_MIN_OPTIONS, useAnchoredMenu } from "./SelectControl.tsx";

/** The place at the start of the top bar's controls where a view puts its Filter button; Layout provides it. */
export const FilterSlotContext = createContext<HTMLElement | null>(null);

export const LINK_CLASS =
	"rounded-sm text-[13px] font-medium text-blue-600 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:text-blue-400";
const BADGE_CLASS =
	"inline-grid h-[18px] min-w-[18px] place-items-center rounded-[5px] bg-blue-50 px-1.5 text-[11px] font-semibold text-blue-700 dark:bg-blue-500/15 dark:text-blue-300";
const ROW_CLASS =
	"flex h-8 w-full items-center gap-2.5 whitespace-nowrap rounded-md px-2 text-left text-[13px] text-gray-700 hover:bg-gray-100 focus:bg-gray-100 focus:outline-none dark:text-gray-200 dark:hover:bg-white/5 dark:focus:bg-white/5";

function CheckBox({ checked }: { checked: boolean }) {
	return (
		<span
			aria-hidden="true"
			className={`grid h-4 w-4 shrink-0 place-items-center rounded border ${checked ? "border-blue-500 bg-blue-500 text-white" : "border-gray-300 dark:border-gray-600"}`}
		>
			{checked ? (
				<svg className="h-3 w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3}>
					<path strokeLinecap="round" strokeLinejoin="round" d="M5 12l5 5L20 7" />
				</svg>
			) : null}
		</span>
	);
}

/** Space and Enter tick a checkbox row; true when the key was one of them. */
function tick(event: React.KeyboardEvent, action: () => void): boolean {
	if (event.key !== " " && event.key !== "Enter") return false;
	event.preventDefault();
	action();
	return true;
}

/** Up, Down, Home and End move focus among `items`. */
function rove(event: React.KeyboardEvent, items: HTMLElement[]): void {
	const index = items.indexOf(document.activeElement as HTMLElement);
	const moves: Record<string, number> = { ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: items.length - 1 };
	const next = moves[event.key];
	if (next === undefined) return;
	event.preventDefault();
	items[Math.max(0, Math.min(items.length - 1, next))]?.focus();
}

/**
 * A panel that opens from a button and stays open while its controls change filters. Focus moves into it as it opens;
 * Escape, or Tab past its first or last control, closes it and returns focus to the button.
 */
function usePopover(label: string, align: "start" | "end", minWidth: number) {
	const [open, setOpen] = useState(false);
	const triggerRef = useRef<HTMLButtonElement>(null);
	const menuRef = useRef<HTMLDivElement>(null);
	const { style, place } = useAnchoredMenu(open, setOpen, triggerRef, menuRef, { minWidth, height: 400, align });
	useEffect(() => {
		if (open) menuRef.current?.querySelector<HTMLElement>("input, [tabindex='0']")?.focus({ preventScroll: true });
	}, [open]);
	const close = () => {
		setOpen(false);
		triggerRef.current?.focus();
	};
	const onKeyDown = (event: React.KeyboardEvent) => {
		if (event.key === "Escape") {
			event.preventDefault();
			event.stopPropagation();
			close();
		} else if (event.key === "Tab") {
			const controls = [...(menuRef.current?.querySelectorAll<HTMLElement>("button, input") ?? [])].filter((element) => element.tabIndex >= 0);
			if (document.activeElement !== (event.shiftKey ? controls[0] : controls.at(-1))) return;
			event.preventDefault();
			close();
		}
	};
	const triggerProps = {
		ref: triggerRef,
		type: "button" as const,
		"aria-haspopup": "dialog" as const,
		"aria-expanded": open,
		onClick: () => {
			if (!open) place();
			setOpen(!open);
		},
	};
	const render = (content: React.ReactNode) =>
		open
			? createPortal(
					// biome-ignore lint/a11y/noStaticElementInteractions: the dialog listens for Escape and Tab on behalf of its controls
					<div ref={menuRef} role="dialog" aria-label={label} className={MENU_SURFACE_CLASS} style={style} onKeyDown={onKeyDown}>
						{content}
					</div>,
					document.body,
				)
			: null;
	return { triggerProps, render };
}

/**
 * One field's values as checkboxes, with "is / is not" and Clear; every change applies at once. A list of more than
 * eight values has a search box. Up and Down move between the values, Space ticks one, Left goes back to `onBack`.
 */
function ValueList({ state, fieldKey, onBack }: { state: TaskFilterState; fieldKey: string; onBack?: () => void }) {
	const label = state.label(fieldKey);
	const options = state.options(fieldKey);
	const filter = state.filters.find((each) => each.key === fieldKey);
	const selected = new Set(filter?.values);
	const [draftNot, setDraftNot] = useState(false);
	const not = filter?.not ?? draftNot;
	const [query, setQuery] = useState("");
	const shown = query ? options.filter((option) => matchesQuery(option.label, query)) : options;
	const [active, setActive] = useState(() => Math.max(0, options.findIndex((option) => selected.has(option.value))));
	const current = Math.min(active, shown.length - 1);
	const searchable = options.length > SEARCH_MIN_OPTIONS;
	const searchRef = useRef<HTMLInputElement>(null);
	const listRef = useRef<HTMLDivElement>(null);
	const rows = () => [...(listRef.current?.querySelectorAll<HTMLElement>("[role='checkbox']") ?? [])];

	const write = (values: Set<string>, negate: boolean) => {
		const ordered = options.map((option) => option.value).filter((value) => values.has(value));
		const others = [...values].filter((value) => !ordered.includes(value));
		state.setFilter(fieldKey, { key: fieldKey, not: negate, values: [...ordered, ...others] } satisfies TaskFilter);
	};
	const toggle = (value: string) => {
		const next = new Set(selected);
		if (!next.delete(value)) next.add(value);
		write(next, not);
	};
	const negate = (next: boolean) => {
		setDraftNot(next);
		if (filter) write(selected, next);
	};
	const onRowKey = (event: React.KeyboardEvent, index: number, value: string) => {
		if (tick(event, () => toggle(value))) return;
		if (event.key === "ArrowUp" && index === 0 && searchable) {
			event.preventDefault();
			searchRef.current?.focus();
		} else if (event.key === "ArrowLeft" && onBack) {
			event.preventDefault();
			onBack();
		} else rove(event, rows());
	};

	return (
		<div className="flex h-full w-60 flex-col">
			<div className="flex h-9 shrink-0 items-center justify-between gap-3 px-2 text-[13px] font-semibold text-gray-900 dark:text-gray-100">
				<span className="truncate">{label}</span>
				<SegmentedControl
					aria-label={`${label} condition`}
					value={not ? "not" : "is"}
					onChange={(value) => negate(value === "not")}
					options={[
						{ value: "is", label: "is" },
						{ value: "not", label: "is not" },
					]}
				/>
			</div>
			{searchable ? (
				<MenuSearch
					inputRef={searchRef}
					aria-label={`Search ${label}`}
					value={query}
					onChange={(event) => {
						setQuery(event.target.value);
						setActive(0);
					}}
					onKeyDown={(event) => {
						if (event.key !== "ArrowDown") return;
						event.preventDefault();
						rows()[0]?.focus();
					}}
				/>
			) : null}
			<div ref={listRef} role="group" aria-label={`${label} values`} className="max-h-[264px] min-h-0 flex-1 overflow-y-auto py-1">
				{shown.length === 0 ? (
					<p className="px-2 py-1.5 text-[13px] text-gray-500 dark:text-gray-400">{query ? "Nothing matches" : "Nothing to choose"}</p>
				) : (
					shown.map((option, index) => (
						<button
							key={option.value}
							type="button"
							role="checkbox"
							aria-checked={selected.has(option.value)}
							tabIndex={index === current ? 0 : -1}
							onFocus={() => setActive(index)}
							onClick={() => toggle(option.value)}
							onKeyDown={(event) => onRowKey(event, index, option.value)}
							className={ROW_CLASS}
						>
							<CheckBox checked={selected.has(option.value)} />
							<span className="truncate">{option.label}</span>
						</button>
					))
				)}
			</div>
			<div className="mt-auto flex h-8 shrink-0 items-center justify-end border-t border-gray-200 px-2 dark:border-gray-700">
				<button type="button" aria-label={`Clear the ${label} filter`} onClick={() => state.setFilter(fieldKey, null)} className={LINK_CLASS}>
					Clear
				</button>
			</div>
		</div>
	);
}

const ROW_PX = 32;
const SEARCH_PX = 41;
// A list scrolls past eight rows, as it gets a search box past eight entries.
const listHeight = (count: number) => Math.min(Math.max(count, 1), SEARCH_MIN_OPTIONS) * ROW_PX;

/**
 * Room for the field list and for the longest value list, each up to eight rows, so the panel keeps one height while
 * focus moves between fields. The sums follow the fixed heights of the rows, search boxes, headers and footers.
 */
function panelHeight(state: TaskFilterState): number {
	const search = (count: number) => (count > SEARCH_MIN_OPTIONS ? SEARCH_PX : 0);
	const fields = search(state.keys.length) + 12 + listHeight(state.keys.length);
	const values = state.keys
		.filter((key) => key !== OVERDUE)
		.map((key) => state.options(key).length)
		.map((count) => 12 + 36 + search(count) + 8 + listHeight(count) + 32);
	return Math.max(fields, ...values);
}

/**
 * The view's filter fields on the left and the chosen field's values on the right. More than eight fields get a search
 * box. Up and Down move between the fields, Right goes into the values; Overdue turns on and off in place.
 */
function FilterPanel({ state }: { state: TaskFilterState }) {
	const [height] = useState(() => panelHeight(state));
	const [query, setQuery] = useState("");
	const matching = (text: string) => (text ? state.keys.filter((key) => matchesQuery(state.label(key), text)) : state.keys);
	const shown = matching(query);
	const [current, setCurrent] = useState(
		() => state.filters.find((filter) => filter.key !== OVERDUE)?.key ?? state.keys.find((key) => key !== OVERDUE),
	);
	const [focused, setFocused] = useState(current ?? state.keys[0]);
	const tabStop = focused && shown.includes(focused) ? focused : shown[0];
	const searchable = state.keys.length > SEARCH_MIN_OPTIONS;
	const searchRef = useRef<HTMLInputElement>(null);
	const fieldsRef = useRef<HTMLDivElement>(null);
	const valuesRef = useRef<HTMLDivElement>(null);
	const fieldRows = () => [...(fieldsRef.current?.querySelectorAll<HTMLElement>("button") ?? [])];
	const overdue = state.filters.some((filter) => filter.key === OVERDUE);
	const toggleOverdue = () => state.setFilter(OVERDUE, overdue ? null : { key: OVERDUE, not: false, values: [] });
	const onFieldKey = (event: React.KeyboardEvent) => {
		if (event.key === "ArrowRight") {
			event.preventDefault();
			valuesRef.current?.querySelector<HTMLElement>("input, [tabindex='0']")?.focus();
		} else if (event.key === "ArrowUp" && searchable && fieldRows()[0] === document.activeElement) {
			event.preventDefault();
			searchRef.current?.focus();
		} else rove(event, fieldRows());
	};
	const search = (next: string) => {
		setQuery(next);
		const matches = matching(next);
		if (current && !matches.includes(current)) setCurrent(matches.find((key) => key !== OVERDUE) ?? current);
	};
	return (
		<div className="flex" style={{ height }}>
			<div className="flex w-44 shrink-0 flex-col border-r border-gray-200 dark:border-gray-700">
				{searchable ? (
					<MenuSearch
						inputRef={searchRef}
						aria-label="Search filter fields"
						value={query}
						onChange={(event) => search(event.target.value)}
						onKeyDown={(event) => {
							if (event.key !== "ArrowDown" && event.key !== "Enter") return;
							event.preventDefault();
							fieldRows()[0]?.focus();
						}}
					/>
				) : null}
				<div ref={fieldsRef} role="group" aria-label="Filter fields" className="min-h-0 flex-1 overflow-y-auto p-1.5">
					{shown.length === 0 ? <p className="px-2 py-1.5 text-[13px] text-gray-500 dark:text-gray-400">Nothing matches</p> : null}
					{shown.map((key) => {
						const roving = { tabIndex: key === tabStop ? 0 : -1, onKeyDown: onFieldKey };
						if (key === OVERDUE)
							return (
								<button
									key={key}
									type="button"
									role="checkbox"
									aria-checked={overdue}
									{...roving}
									onKeyDown={(event) => tick(event, toggleOverdue) || onFieldKey(event)}
									onFocus={() => setFocused(key)}
									onClick={toggleOverdue}
									className={`${ROW_CLASS} justify-between`}
								>
									{state.label(key)}
									<CheckBox checked={overdue} />
								</button>
							);
						const count = state.filters.find((filter) => filter.key === key)?.values.length ?? 0;
						return (
							<button
								key={key}
								type="button"
								aria-current={key === current ? "true" : undefined}
								{...roving}
								onFocus={() => {
									setFocused(key);
									setCurrent(key);
								}}
								onClick={() => setCurrent(key)}
								className={`${ROW_CLASS} justify-between ${key === current ? "bg-gray-100 text-gray-900 dark:bg-white/5 dark:text-gray-100" : ""}`}
							>
								{state.label(key)}
								{count ? <span className={BADGE_CLASS}>{count}</span> : null}
							</button>
						);
					})}
				</div>
			</div>
			{current ? (
				<div ref={valuesRef} className="h-full p-1.5">
					<ValueList
						key={current}
						state={state}
						fieldKey={current}
						onBack={() => fieldsRef.current?.querySelector<HTMLElement>("[aria-current]")?.focus()}
					/>
				</div>
			) : null}
		</div>
	);
}

/** The Filter button, placed in the top bar, with the number of filters in use; absent when the view has no filters. */
export function FilterButton({ state }: { state: TaskFilterState }) {
	const slot = useContext(FilterSlotContext);
	const popover = usePopover("Filters", "end", 420);
	if (!slot || state.keys.length === 0) return null;
	const count = state.filters.length;
	return createPortal(
		<>
			<button
				{...popover.triggerProps}
				aria-label={count ? `Filter, ${count} in use` : "Filter"}
				className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-md border border-gray-300 px-3 text-[13px] font-medium text-gray-700 transition-colors hover:bg-gray-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-gray-600 dark:text-gray-200 dark:hover:bg-white/5"
			>
				<svg aria-hidden="true" className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
					<path strokeLinecap="round" d="M4 6h16M7 12h10M10 18h4" />
				</svg>
				Filter
				{count ? <span className={BADGE_CLASS}>{count}</span> : null}
			</button>
			{popover.render(<FilterPanel state={state} />)}
			<span aria-hidden="true" className="mx-1 h-6 w-px bg-gray-300 dark:bg-gray-600" />
		</>,
		slot,
	);
}

function FilterPill({ state, filter }: { state: TaskFilterState; filter: TaskFilter }) {
	const label = state.label(filter.key);
	const popover = usePopover(`${label} filter`, "start", 240);
	const options = state.options(filter.key);
	const names = filter.values.map((value) => options.find((option) => option.value === value)?.label ?? value);
	return (
		<span className="inline-flex h-8 items-center rounded-lg border border-blue-400 bg-blue-50 pr-1 text-[13px] text-gray-900 dark:border-blue-500/60 dark:bg-blue-500/10 dark:text-gray-100">
			{filter.key === OVERDUE ? (
				<span className="pl-3 pr-1.5">{label}</span>
			) : (
				<button
					{...popover.triggerProps}
					className="h-full whitespace-nowrap rounded-l-lg pl-3 pr-1.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
				>
					{label}: {filter.not ? "not " : ""}
					<b className="font-semibold">{names.length > 2 ? `${names.length} selected` : names.join(", ")}</b>
				</button>
			)}
			<button
				type="button"
				aria-label={`Remove the ${label} filter`}
				onClick={() => state.setFilter(filter.key, null)}
				className="grid h-[22px] w-[22px] place-items-center rounded-md text-blue-600 hover:bg-blue-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:text-blue-300 dark:hover:bg-blue-500/20"
			>
				<svg aria-hidden="true" className="h-3 w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
					<path strokeLinecap="round" d="M6 18L18 6M6 6l12 12" />
				</svg>
			</button>
			{popover.render(
				<div className="p-1.5">
					<ValueList state={state} fieldKey={filter.key} />
				</div>,
			)}
		</span>
	);
}

/** Each filter in use as a pill, on as many full-width lines as they need. */
export function FilterPills({ state }: { state: TaskFilterState }) {
	if (state.filters.length === 0) return null;
	return (
		<div role="group" aria-label="Filters in use" className="flex flex-wrap items-center gap-2">
			{state.filters.map((filter) => (
				<FilterPill
					key={state.filters.filter((each) => each.key === filter.key).length > 1 ? `${filter.key}:${filter.not}` : filter.key}
					state={state}
					filter={filter}
				/>
			))}
		</div>
	);
}
