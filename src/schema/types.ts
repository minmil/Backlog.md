export const FIELD_TYPES = [
	"id",
	"text",
	"bool",
	"date",
	"datetime",
	"enum",
	"multi-enum",
	"string-list",
	"user",
	"user-list",
	"task-ref",
	"task-ref-list",
	"milestone-ref",
	"number",
	"sequence",
] as const;

export type FieldType = (typeof FIELD_TYPES)[number];
/** `log` is the older name for `update`. */
export const SECTION_KINDS = ["markdown", "checklist", "update", "history", "log"] as const;
export type SectionKind = (typeof SECTION_KINDS)[number];
export type SchemaCondition = Record<string, string | boolean | Array<string | boolean>>;

export interface SchemaUser {
	handle: string;
	name: string;
	/** Shown where a view displays users as initials; derived from the name when omitted. */
	initials?: string;
	default?: boolean;
}

/** How a view shows a user: the full name or initials. */
export type UserDisplay = "name" | "initials";

/** How close a date under its overdue rule is: green, yellow or red. */
export type Urgency = "safe" | "warning" | "urgent";

/** A date field's urgency thresholds in days left, 7 and 3 unless it sets them. */
export const deadlineDays = (field: Pick<SchemaField, "safe_days" | "warning_days">) => ({
	safe: field.safe_days ?? 7,
	warning: field.warning_days ?? 3,
});

export interface SchemaField {
	type: FieldType;
	label?: string;
	description?: string;
	core?: boolean;
	managed?: boolean;
	hidden?: boolean;
	required?: boolean;
	default?: unknown;
	values?: string[];
	/** Outcomes available when the final status is reached (status field only). */
	outcomes?: string[];
	/** Record the date on entry to the final status (status field only). */
	outcome_date?: boolean;
	/** Clear these fields on entry to the final status (status field only). */
	outcome_clears?: string[];
	lang?: string;
	translation_of?: string;
	track_changes?: boolean;
	overdue_when?: SchemaCondition;
	/** Days left from which a date under its overdue rule reads green; fewer read yellow (date fields only). */
	safe_days?: number;
	/** Days left from which a date under its overdue rule reads yellow; fewer, and past dates, read red (date fields only). */
	warning_days?: number;
	scope?: string;
	prefixes?: Record<string, string>;
	pad?: number;
	assign_when?: SchemaCondition;
}

export interface SchemaSection {
	kind: SectionKind;
	title: string;
	description?: string;
	lang?: string;
	translation_of?: string;
	required?: boolean;
	/** Record old and new checklist states in automatic History. */
	track_changes?: boolean;
}

export interface TaskDetailFieldSection {
	title: string;
	fields: string[];
}

/** What the task view header shows. Only listed fields appear, so custom fields never need code to be displayed. */
export interface TaskDetailHeader {
	/** A visible sequence shown beside the task ID in the title row. */
	reference_field?: string;
	/** The row under the title, as groups separated by a divider. */
	fields: string[][];
	/** Fields shown beside the parent task in the link above the title. */
	parent_fields: string[];
}

export interface TaskSchema {
	users: SchemaUser[];
	fields: Record<string, SchemaField>;
	sections: Record<string, SchemaSection>;
	ui: {
		/** The task filters of every view without a `filters` list of its own. */
		task_filters?: string[];
		board: { card_fields: string[]; card_id_field?: string; user_display?: UserDisplay; filters?: string[] };
		task_list: { frozen_columns: string[]; columns: string[]; user_display?: UserDisplay; filters?: string[] };
		statistics?: { filters?: string[] };
		milestone_tasks: { columns: string[]; user_display?: UserDisplay };
		task_detail: { field_order: string[]; field_sections?: TaskDetailFieldSection[]; header?: TaskDetailHeader };
	};
}

export interface SchemaIssue {
	key: string;
	message: string;
	severity?: "warning";
}

export class TaskSchemaError extends Error {
	constructor(
		readonly issues: SchemaIssue[],
		readonly path?: string,
	) {
		super(
			`${path ? `${path}: ` : ""}Invalid task schema:\n${issues.map((issue) => `- ${issue.key}: ${issue.message}`).join("\n")}`,
		);
		this.name = "TaskSchemaError";
	}
}
