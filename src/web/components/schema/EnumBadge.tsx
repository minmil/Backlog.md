import type React from "react";
import { formatPriorityLabel } from "../../../utils/priority-config.ts";
import { PILL_CLASS } from "../task-table-layout.ts";

const PALETTES = [
	"bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300",
	"bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300",
	"bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300",
	"bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-200",
	"bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300",
	"bg-cyan-100 text-cyan-700 dark:bg-cyan-900/40 dark:text-cyan-300",
	"bg-fuchsia-100 text-fuchsia-700 dark:bg-fuchsia-900/40 dark:text-fuchsia-300",
	"bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300",
] as const;
// Red and orange are kept for warnings, so no ordinary enum value gets them as its dot.
const DOT_PALETTES = ["bg-teal-500", "bg-blue-500", "bg-violet-500", "bg-slate-500", "bg-amber-500", "bg-cyan-500", "bg-fuchsia-500", "bg-emerald-500"] as const;

/** Blocked is the one status that warns, so it gets the same bold orange wherever a status is shown. */
export const isBlockedStatus = (status: string) => status.trim().toLowerCase() === "blocked";
/** Type and priority keep their own colour-coded badges; every other enum shows as a pill with a coloured dot. */
export const usesDotBadge = (fieldKey: string) => fieldKey !== "type" && fieldKey !== "priority";
export const BLOCKED_TEXT_CLASS = "font-semibold text-orange-600 dark:text-orange-400";
const BLOCKED_DOT_CLASS = "bg-orange-500 dark:bg-orange-400";

const DEFAULT_TYPE_INDICES: Record<string, number> = {
	bug: 0,
	feature: 1,
	enhancement: 2,
	task: 3,
	chore: 4,
	docs: 5,
	spike: 6,
};

/** A value's colour slot: a known type's own slot, else its place among the configured values, else a hash of it. */
function paletteIndex(fieldKey: string, value: string, options: string[]): number {
	const lower = value.toLowerCase();
	if (fieldKey === "type" && DEFAULT_TYPE_INDICES[lower] !== undefined) return DEFAULT_TYPE_INDICES[lower];
	const configuredIndex = options.findIndex((option) => option.toLowerCase() === lower);
	if (configuredIndex >= 0) return configuredIndex % PALETTES.length;
	return [...lower].reduce((hash, letter) => (hash * 31 + letter.charCodeAt(0)) >>> 0, 0) % PALETTES.length;
}

/** The dot colour an enum value shows everywhere, as a background class; a blocked status always warns in orange. */
export function enumDotClass(fieldKey: string, value: string, options: string[] = []): string {
	return fieldKey === "status" && isBlockedStatus(value) ? BLOCKED_DOT_CLASS : (DOT_PALETTES[paletteIndex(fieldKey, value, options)] ?? DOT_PALETTES[0]);
}

export default function EnumBadge({
	fieldKey,
	value,
	options = [],
	className = "",
	neutral = false,
	dot = false,
}: {
	fieldKey: string;
	value: string;
	options?: string[];
	className?: string;
	neutral?: boolean;
	dot?: boolean;
}): React.ReactElement | null {
	if (!value.trim()) return null;
	const priorityStyle: Record<string, string> = {
		high: "bg-red-100 dark:bg-red-900/40 text-red-700 dark:text-red-300",
		medium: "bg-yellow-100 dark:bg-yellow-900/40 text-yellow-700 dark:text-yellow-300",
		low: "bg-green-100 dark:bg-green-900/40 text-green-700 dark:text-green-300",
	};
	const index = paletteIndex(fieldKey, value, options);
	const blocked = fieldKey === "status" && isBlockedStatus(value);
	return (
		<span
			data-field={fieldKey}
			data-task-type={fieldKey === "type" ? value : undefined}
			data-task-project={fieldKey === "project" ? value : undefined}
			title={`${fieldKey}: ${value}`}
			className={dot ? `inline-flex max-w-full items-center gap-1.5 rounded-circle bg-gray-100 px-2 py-0.5 text-xs dark:bg-gray-700 ${blocked ? BLOCKED_TEXT_CLASS : "font-medium text-gray-700 dark:text-gray-200"} ${className}` : fieldKey === "priority"
				? `${PILL_CLASS} transition-colors duration-200 ${priorityStyle[value.toLowerCase()] ?? "bg-gray-100 dark:bg-gray-600 text-gray-700 dark:text-gray-200"} ${className}`
				: fieldKey === "status"
					? `${PILL_CLASS} ${neutral ? "bg-gray-100 dark:bg-gray-600 text-gray-700 dark:text-gray-200" : PALETTES[index]} ${className}`
					: `inline-flex max-w-full items-center rounded-circle px-2 py-0.5 text-[10px] font-semibold leading-4 ${neutral ? "bg-gray-100 dark:bg-gray-600 text-gray-700 dark:text-gray-200" : PALETTES[index]} ${className}`}
		>
			{dot ? <span aria-hidden="true" className={`h-1.5 w-1.5 shrink-0 rounded-circle ${enumDotClass(fieldKey, value, options)}`} /> : null}
			<span className={fieldKey === "priority" || fieldKey === "status" ? undefined : "truncate"}>{fieldKey === "priority" ? value.toLowerCase() === "medium" ? "Med" : formatPriorityLabel(value) : value}</span>
		</span>
	);
}
