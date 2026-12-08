import type React from "react";
import { useEffect, useState } from "react";
import type { Milestone, Task } from "../../../types/index.ts";
import { isTerminalStatus } from "../../../utils/terminal-status.ts";
import { daysFromToday } from "../../utils/date-display.ts";
import { HiddenSelect, matchesQuery, type PickerGroup, type PickerRow, SELECT_TRIGGER_CLASS, SelectChevron, usePicker } from "../SelectControl.tsx";
import { useSchema } from "./SchemaProvider.tsx";

interface Props {
	value: string;
	onChange: (value: string) => void;
	milestones: Milestone[];
	/** Counted per milestone on each row. */
	tasks?: Task[];
	/** Choices above the milestones, such as "No release" in a form or "All releases" in a filter. */
	choices?: { value: string; label: string }[];
	/** The field's name, for the search box and screen readers. */
	label: string;
	"aria-label"?: string;
	/** Shown before the value, as filter dropdowns do. */
	fieldLabel?: string;
	id?: string;
	className?: string;
	minWidthClass?: string;
	disabled?: boolean;
}

type Dated = { milestone: Milestone; delta: number | null };

/** The due date, unless the title already carries it, as in "UAT 2026-12-11". */
const dateBesideTitle = (milestone: Milestone | undefined): string | null => {
	const date = milestone?.dueDate?.slice(0, 10);
	return date && !milestone?.title.includes(date) ? date : null;
};
const whenLabel = (delta: number): string =>
	delta === 0 ? "today" : delta > 0 ? `in ${delta} ${delta === 1 ? "day" : "days"}` : `${-delta} ${delta === -1 ? "day" : "days"} ago`;
const byDelta = (direction: 1 | -1) => (a: Dated, b: Dated) => direction * ((a.delta ?? 0) - (b.delta ?? 0)) || a.milestone.title.localeCompare(b.milestone.title);
const isUpcoming = (item: Dated) => item.delta !== null && item.delta >= 0;

/**
 * The dropdown for every milestone choice: forms, filters and reassigning. Many milestones share a prefix and differ only
 * by date, so they are searchable by any words of their title or due date and sorted by due date: upcoming nearest first,
 * then past ones (folded until asked for or searched), then undated. Each row shows how far away it is and its tasks.
 */
export default function MilestonePicker({ value, onChange, milestones, tasks, choices = [], label, fieldLabel, id, className = "", minWidthClass = "w-full", disabled, ...props }: Props): React.ReactElement {
	const { schema } = useSchema();
	const [showPast, setShowPast] = useState(false);

	const dated: Dated[] = milestones.map((milestone) => ({ milestone, delta: milestone.dueDate ? daysFromToday(milestone.dueDate) : null }));
	const nextId = dated.filter(isUpcoming).sort(byDelta(1))[0]?.milestone.id;
	const current = dated.find((item) => item.milestone.id === value);
	const currentDate = dateBesideTitle(current?.milestone);

	const counts = new Map<string, { open: number; total: number }>();
	const statuses = schema.fields.status?.values ?? [];
	for (const task of tasks ?? []) {
		if (!task.milestone) continue;
		const entry = counts.get(task.milestone) ?? { open: 0, total: 0 };
		entry.total += 1;
		if (!isTerminalStatus(task.status, statuses)) entry.open += 1;
		counts.set(task.milestone, entry);
	}
	const countLabel = (milestone: Milestone): string | null => {
		if (!tasks) return null;
		const entry = counts.get(milestone.id) ?? counts.get(milestone.title);
		if (!entry) return "no tasks";
		return entry.open === 0 ? `all ${entry.total} done` : `${entry.open} of ${entry.total} open`;
	};

	const milestoneRow = ({ milestone, delta }: Dated): PickerRow => {
		const date = dateBesideTitle(milestone);
		const meta = [delta !== null ? whenLabel(delta) : null, countLabel(milestone)].filter(Boolean).join(" · ");
		return {
			value: milestone.id,
			text: milestone.title,
			selected: milestone.id === value,
			onPick: () => onChange(milestone.id),
			content: <>
				<span className="flex items-baseline gap-2">
					<span className="min-w-0 flex-1 truncate font-medium">{milestone.title}</span>
					{milestone.id === nextId ? <span className="shrink-0 rounded bg-blue-100 px-1.5 text-[10px] font-semibold uppercase tracking-wide text-blue-700 dark:bg-blue-500/20 dark:text-blue-300">Next</span> : null}
					{date ? <span className="shrink-0 text-xs tabular-nums text-gray-500 dark:text-gray-400">{date}</span> : null}
				</span>
				{meta ? <span className="mt-0.5 block text-xs font-normal text-gray-500 dark:text-gray-400">{meta}</span> : null}
			</>,
		};
	};
	const groups = (query: string): PickerGroup[] => {
		const pool = dated.filter((item) => (query ? matchesQuery(`${item.milestone.title} ${item.milestone.id} ${item.milestone.dueDate ?? ""}`, query) : item.milestone.id !== value));
		const past = pool.filter((item) => item.delta !== null && item.delta < 0).sort(byDelta(-1));
		const pinned: PickerRow[] = !query && value && !choices.some((choice) => choice.value === value) ? [current ? milestoneRow(current) : { value, text: value, selected: true, onPick: () => onChange(value) }] : [];
		const choiceRows = choices.filter((choice) => matchesQuery(choice.label, query)).map((choice): PickerRow => ({ value: choice.value, text: choice.label, selected: choice.value === value, onPick: () => onChange(choice.value) }));
		return [
			{ rows: [...pinned, ...choiceRows] },
			{ title: "Upcoming", rows: pool.filter(isUpcoming).sort(byDelta(1)).map(milestoneRow) },
			{ title: "Past", rows: past.length > 0 && !query && !showPast ? [{ text: `Show ${past.length} past`, keepOpen: true, onPick: () => setShowPast(true) }] : past.map(milestoneRow) },
			{ title: "No date", rows: pool.filter((item) => item.delta === null).map(milestoneRow) },
		];
	};
	const picker = usePicker({ label, groups, search: true, placeholder: "Search by name or date", minWidth: 320 });
	useEffect(() => {
		if (!picker.open) setShowPast(false);
	}, [picker.open]);

	const shownValue = current?.milestone.title ?? choices.find((choice) => choice.value === value)?.label ?? value;
	return <span className={`relative inline-flex ${className}`}>
		<HiddenSelect picker={picker} id={id} value={value} onChange={(event) => onChange(event.target.value)} disabled={disabled}>
			{[...choices, ...(value && !current && !choices.some((choice) => choice.value === value) ? [{ value, label: value }] : []), ...milestones.map((milestone) => ({ value: milestone.id, label: milestone.title }))].map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
		</HiddenSelect>
		<button {...picker.triggerProps} aria-label={props["aria-label"] ?? label} disabled={disabled} className={`${minWidthClass} ${SELECT_TRIGGER_CLASS} flex items-center gap-2`}>
			<span className="min-w-0 flex-1 truncate">{fieldLabel ? <strong className="mr-2 font-medium">{fieldLabel}</strong> : null}{shownValue}</span>
			{currentDate ? <span className="shrink-0 text-xs tabular-nums text-gray-500 dark:text-gray-400">{currentDate}</span> : null}
		</button>
		<SelectChevron />
		{picker.menu}
	</span>;
}
