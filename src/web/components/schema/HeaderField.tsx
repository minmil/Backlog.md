import type { FieldValue as RegistryFieldValue } from "../../../schema/field-registry.ts";
import type { Milestone } from "../../../types/index.ts";
import { daysFromToday } from "../../utils/date-display.ts";
import type { Urgency } from "../../../schema/types.ts";
import FieldValue, { URGENCY_TEXT } from "./FieldValue.tsx";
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
export default function HeaderField({ fieldKey, value, urgency, milestones }: { fieldKey: string; value: RegistryFieldValue | null | undefined; urgency?: Urgency; milestones?: Milestone[] }) {
	const { schema } = useSchema();
	const field = schema.fields[fieldKey];
	if (!field || !hasHeaderValue(value)) return null;
	if (field.type === "date" || field.type === "datetime") {
		const label = field.label ?? fieldKey;
		const date = String(value).slice(0, 10);
		const relative = relativeDateLabel(date, urgency === "urgent");
		return <span data-field={fieldKey} title={`${label}: ${date}`}>
			<span className="text-gray-500 dark:text-gray-400">{label}</span>{" "}
			<span className={urgency ? `${URGENCY_TEXT[urgency]} ${relative.endsWith("overdue") ? "font-medium" : ""}` : undefined}>{relative}</span>
		</span>;
	}
	return <FieldValue fieldKey={fieldKey} value={value} variant="card" milestones={milestones} userDisplay="name" />;
}
