import type React from "react";
import type { FieldValue as RegistryFieldValue } from "../../../schema/field-registry.ts";
import { getMilestoneLabel } from "../../../core/milestones.ts";
import type { Urgency, UserDisplay } from "../../../schema/types.ts";
import type { Milestone } from "../../../types/index.ts";
import StoredDate from "../StoredDate.tsx";
import { daysFromToday } from "../../utils/date-display.ts";
import EnumBadge, { usesDotBadge } from "./EnumBadge.tsx";
import { useSchema } from "./SchemaProvider.tsx";
import UserChip from "./UserChip.tsx";
import { useSnapshotMode } from "../../contexts/SnapshotModeContext.tsx";
import { useTaskIdIndex } from "../../contexts/TaskIdIndexContext.tsx";
import { resolveTaskReference } from "../../utils/task-id-links.ts";

interface Props {
	fieldKey: string;
	value: RegistryFieldValue | null | undefined;
	variant: "card" | "cell" | "detail";
	dateFormat?: string;
	/** Green, yellow or red for a date under its overdue rule. */
	urgency?: Urgency;
	milestones?: Milestone[];
	/** How cards and table cells show users; the detail view always shows names. */
	userDisplay?: UserDisplay;
}

export const URGENCY_TEXT: Record<Urgency, string> = {
	safe: "text-emerald-600 dark:text-emerald-400",
	warning: "text-amber-600 dark:text-amber-400",
	urgent: "text-red-600 dark:text-red-400",
};

export default function FieldValue({
	fieldKey,
	value,
	variant,
	dateFormat,
	urgency,
	milestones,
	userDisplay = "name",
}: Props): React.ReactElement | null {
	const { schema } = useSchema();
	const snapshotMode = useSnapshotMode();
	const taskIndex = useTaskIdIndex();
	const definition = schema.fields[fieldKey];
	if (!definition || value === null || value === undefined || value === "" || (Array.isArray(value) && !value.length)) {
		return variant === "cell" ? <span className="text-gray-400 dark:text-gray-500">–</span> : null;
	}
	if (definition.type === "bool") {
		if (variant === "card")
			return value ? <EnumBadge fieldKey={fieldKey} value={definition.label ?? fieldKey} /> : null;
		return <span aria-label={value ? "Yes" : "No"}>{value ? "✓" : "–"}</span>;
	}
	if (definition.type === "date" || definition.type === "datetime") {
		const late = urgency === "urgent" ? -(daysFromToday(String(value)) ?? 0) : 0;
		return (
			<span className={urgency ? URGENCY_TEXT[urgency] : undefined}>
				<StoredDate
					value={String(value)}
					compact={variant !== "detail" && fieldKey !== "due_date"}
					dateFormat={dateFormat}
				/>
				{late > 0 ? <span className="ml-1 text-xs">{late}d overdue</span> : null}
			</span>
		);
	}
	if (definition.type === "milestone-ref" && milestones) {
		return <span>{getMilestoneLabel(String(value), milestones)}</span>;
	}
	if (definition.type === "enum" && variant === "card") {
		return <EnumBadge fieldKey={fieldKey} value={String(value)} options={definition.values} dot={usesDotBadge(fieldKey)} />;
	}
	if (definition.type === "sequence" && variant === "card") {
		return <EnumBadge fieldKey={fieldKey} value={String(value)} neutral />;
	}
	if (definition.type === "user" || definition.type === "user-list") {
		const handles = (Array.isArray(value) ? value : [value]).map(String);
		if (variant === "detail") return <span className="flex flex-wrap gap-2 text-sm">{handles.map((handle) => <UserChip key={handle} handle={handle} />)}</span>;
		// Cards have room for one person, table cells for two; the rest become a count.
		const shown = variant === "card" ? 1 : 2;
		return <span className="inline-flex min-w-0 max-w-full items-center gap-1 align-middle">
			{handles.slice(0, shown).map((handle) => <UserChip key={handle} handle={handle} display={userDisplay} />)}
			{handles.length > shown ? <span className="shrink-0 text-[11px] text-gray-500 dark:text-gray-400">+{handles.length - shown}</span> : null}
		</span>;
	}
	if (snapshotMode && (definition.type === "task-ref" || definition.type === "task-ref-list")) {
		const refs = Array.isArray(value) ? value : [String(value)];
		return (
			<span className="flex flex-wrap gap-1">
				{refs.map((reference) => {
					const id = String(reference);
					return resolveTaskReference(taskIndex, id) ? (
						<a
							key={id}
							href={`/tasks/${encodeURIComponent(id)}`}
							className="text-blue-700 underline dark:text-blue-300"
						>
							{id}
						</a>
					) : (
						<span key={id}>{id}</span>
					);
				})}
			</span>
		);
	}
	if (Array.isArray(value)) {
		if (variant === "cell") return <span>{value.join(", ")}</span>;
		if (variant === "card")
			return (
				<span className="flex flex-wrap gap-1">
					{value.slice(0, 3).map((item) => (
						<span
							key={item}
							className="inline-block px-1.5 py-0.5 text-[10px] bg-gray-100 dark:bg-gray-600 text-gray-600 dark:text-gray-300 rounded transition-colors duration-200"
						>
							{item}
						</span>
					))}
					{value.length > 3 ? (
						<span className="inline-block px-1.5 py-0.5 text-[10px] text-gray-400 dark:text-gray-500">
							+{value.length - 3}
						</span>
					) : null}
				</span>
			);
		return (
			<span className="flex flex-wrap gap-2">
				{value.map((item) => (
					<span
						key={item}
						className="inline-flex items-center px-2 py-0.5 text-sm bg-blue-100 dark:bg-blue-900/50 text-blue-800 dark:text-blue-200 rounded-md"
					>
						{item}
					</span>
				))}
			</span>
		);
	}
	return <span>{String(value)}</span>;
}
