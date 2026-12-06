import type { TaskSchema, UserDisplay } from "../../schema/types.ts";
import { formatPriorityLabel } from "../../utils/priority-config.ts";

export const PILL_CLASS =
	"inline-flex items-center justify-center rounded-circle px-2 py-0.5 text-[11px] font-medium whitespace-nowrap";

export const FIELD_WIDTHS_REM: Record<string, number> = {
	status: 6.5,
	priority: 6.5,
	ordinal: 6,
	labels: 8,
	milestone: 8,
	created_date: 6,
};

// 11px pill characters, 1rem pill padding, and 1.5rem cell padding. The ch
// count is scaled from the table's 16px font to the pill's 11px font.
// Users take a round initials badge or a name pill, depending on the view's user_display.
export function taskFieldWidth(key: string, schema: TaskSchema, userDisplay: UserDisplay = "name"): string {
	const type = schema.fields[key]?.type;
	if (type === "user" || type === "user-list") return userDisplay === "initials" ? "6.5rem" : "9rem";
	const minimum = FIELD_WIDTHS_REM[key] ?? 8;
	if (key !== "status" && key !== "priority") return `${minimum}rem`;
	const values = schema.fields[key]?.values ?? [];
	const labels = key === "priority" ? values.map((value) => formatPriorityLabel(value, values)) : values;
	const longest = Math.max(0, ...labels.map((label) => label.length));
	const characterWidth = Math.ceil((longest * 11) / 16);
	return characterWidth * 0.5 + 2.5 <= minimum
		? `${minimum}rem`
		: `max(${minimum}rem, calc(${characterWidth}ch + 2.5rem))`;
}
