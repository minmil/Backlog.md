import type React from "react";
import type { FieldValue as RegistryFieldValue } from "../../../schema/field-registry.ts";
import type { Milestone, Task } from "../../../types/index.ts";
import SelectControl from "../SelectControl.tsx";
import LabelFilterDropdown from "../LabelFilterDropdown.tsx";
import MilestonePicker from "./MilestonePicker.tsx";
import { useSchema } from "./SchemaProvider.tsx";

interface Props {
	fieldKey: string;
	value: RegistryFieldValue | null | undefined;
	onChange: (value: RegistryFieldValue | null) => void;
	options?: string[];
	context?: string;
	/** Milestones for a milestone field, picked by title and due date; without them its stored values are listed. */
	milestones?: Milestone[];
	tasks?: Task[];
}

const CONTROL_CLASS = "min-w-[140px] h-10 py-2 px-3 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-stone-500 dark:focus:ring-stone-400 transition-colors duration-200";

const pluralLabel = (label: string): string => {
	const lower = label.toLowerCase();
	return lower.endsWith("y") ? `${lower.slice(0, -1)}ies` : `${lower}s`;
};

export default function FieldFilter({ fieldKey, value, onChange, options, context = "board", milestones, tasks }: Props): React.ReactElement | null {
	const { schema } = useSchema();
	const field = schema.fields[fieldKey];
	if (!field || field.hidden) return null;
	const label = field.label ?? fieldKey;
	const choices = options ?? (field.type === "user" || field.type === "user-list" ? schema.users.map((user) => user.handle) : field.values ?? []);
	if (fieldKey === "assignee" && field.type === "user-list") {
		return <SelectControl fieldLabel={label} aria-label={`Filter ${context} by assignee`} value={typeof value === "string" ? value : ""} onChange={(event) => onChange(event.target.value || null)}><option value="">All assignees</option><option value="__unassigned__">Unassigned</option>{choices.map((choice) => <option key={choice} value={choice}>{schema.users.find((user) => user.handle === choice)?.name ?? choice}</option>)}</SelectControl>;
	}
	if (field.type === "multi-enum" || field.type === "string-list" || field.type === "user-list") {
		return <LabelFilterDropdown menuId={fieldKey === "labels" ? "board-labels-filter-menu" : `schema-filter-${fieldKey}`} label={label} availableLabels={choices} selectedLabels={Array.isArray(value) ? value : []} onChange={(items) => onChange(items.length ? items : null)} className="min-w-[200px]" />;
	}
	if (field.type === "milestone-ref" && milestones) {
		return <MilestonePicker fieldLabel={label} label={label} aria-label={`Filter ${context} by ${label.toLowerCase()}`} minWidthClass="min-w-[140px]" value={typeof value === "string" ? value : ""} onChange={(next) => onChange(next || null)} milestones={milestones} tasks={tasks} choices={[{ value: "", label: `All ${pluralLabel(label)}` }]} />;
	}
	if (field.type === "enum" || field.type === "user" || field.type === "milestone-ref") {
		return (
			<SelectControl fieldLabel={label} aria-label={`Filter ${context} by ${label.toLowerCase()}`} value={typeof value === "string" ? value : ""} onChange={(event) => onChange(event.target.value || null)}>
				<option value="">{`All ${pluralLabel(label)}`}</option>
				{choices.map((choice) => <option key={choice} value={choice}>{choice}</option>)}
			</SelectControl>
		);
	}
	if (field.type === "bool") {
		return (
			<SelectControl fieldLabel={label} aria-label={`Filter ${label}`} value={value === null || value === undefined ? "" : String(value)} onChange={(event) => onChange(event.target.value === "" ? null : event.target.value === "true")}>
				<option value="">All {label.toLowerCase()}</option><option value="true">Yes</option><option value="false">No</option>
			</SelectControl>
		);
	}
	if (field.type === "date" || field.type === "datetime" || field.type === "number" || field.type === "sequence") {
		return <input aria-label={`Filter ${label}`} className={CONTROL_CLASS} type={field.type === "date" ? "date" : field.type === "number" ? "number" : "text"} value={value === null || value === undefined ? "" : String(value)} onChange={(event) => onChange(event.target.value === "" ? null : field.type === "number" ? Number(event.target.value) : event.target.value)} />;
	}
	return null;
}
