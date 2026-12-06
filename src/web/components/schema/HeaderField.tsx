import type { FieldValue as RegistryFieldValue } from "../../../schema/field-registry.ts";
import type { Milestone } from "../../../types/index.ts";
import { daysFromToday } from "../../utils/date-display.ts";
import FieldValue from "./FieldValue.tsx";
import { useSchema } from "./SchemaProvider.tsx";

export const hasHeaderValue = (value: RegistryFieldValue | null | undefined): boolean =>
	!(value === undefined || value === null || value === "" || value === false || (Array.isArray(value) && value.length === 0));

/** Today-relative wording for a date; a past date reads as overdue only when the field's overdue_when rule says so. */
export function relativeDateLabel(date: string, overdue: boolean): string {
	const delta = daysFromToday(date) ?? 0;
	if (delta < 0) return overdue ? `${-delta} ${delta === -1 ? "day" : "days"} overdue` : date;
	return delta === 0 ? "today" : `in ${delta} ${delta === 1 ? "day" : "days"}`;
}

/**
 * One field configured in the task view header (`ui.task_detail.header`). It is shown by its type alone, never by its
 * key: dates relative to today under their label, people as name chips, everything else as on a board card.
 */
export default function HeaderField({ fieldKey, value, overdue = false, milestones }: { fieldKey: string; value: RegistryFieldValue | null | undefined; overdue?: boolean; milestones?: Milestone[] }) {
	const { schema } = useSchema();
	const field = schema.fields[fieldKey];
	if (!field || !hasHeaderValue(value)) return null;
	if (field.type === "date" || field.type === "datetime") {
		const label = field.label ?? fieldKey;
		const date = String(value).slice(0, 10);
		const relative = relativeDateLabel(date, overdue);
		return <span data-field={fieldKey} title={`${label}: ${date}`}>
			<span className="text-gray-500 dark:text-gray-400">{label}</span>{" "}
			<span className={overdue && relative.endsWith("overdue") ? "font-medium text-red-600 dark:text-red-400" : undefined}>{relative}</span>
		</span>;
	}
	return <FieldValue fieldKey={fieldKey} value={value} variant="card" milestones={milestones} userDisplay="name" />;
}
