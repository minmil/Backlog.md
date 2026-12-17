import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import matter from "gray-matter";
import { taskFrontmatter } from "../markdown/task-frontmatter.ts";
import type { Task } from "../types/index.ts";
import { getDefaultTaskSchema } from "./default-schema.ts";
import {
	deadlineDays,
	FIELD_TYPES,
	type FieldType,
	type SchemaField,
	type SchemaIssue,
	type SchemaSection,
	type SchemaUser,
	SECTION_KINDS,
	type TaskDetailHeader,
	type TaskSchema,
	TaskSchemaError,
	type UserDisplay,
} from "./types.ts";

export { getDefaultTaskSchema, getDefaultTaskSchemaText } from "./default-schema.ts";
export * from "./types.ts";

const CORE_FIELD_TYPES: Record<string, FieldType> = {
	id: "id",
	title: "text",
	status: "enum",
	assignee: "user-list",
	reporter: "user",
	created_date: "datetime",
	updated_date: "datetime",
	due_date: "date",
	labels: "string-list",
	milestone: "milestone-ref",
	dependencies: "task-ref-list",
	references: "string-list",
	documentation: "string-list",
	modified_files: "string-list",
	parent_task_id: "task-ref",
	subtasks: "task-ref-list",
	priority: "enum",
	type: "enum",
	project: "enum",
	ordinal: "number",
	onStatusChange: "text",
	// Branch is derived from Git and exposed through the canonical field access layer.
	branch: "text",
};

const MANAGED_CORE_FIELDS = new Set(["id", "created_date", "updated_date", "subtasks", "ordinal", "branch"]);
const FILTERABLE_TYPES = new Set<FieldType>([
	"enum",
	"multi-enum",
	"bool",
	"date",
	"user",
	"user-list",
	"string-list",
	"milestone-ref",
	"sequence",
]);
export const MOVED_CONFIG_KEYS: Record<string, string> = {
	statuses: "fields.status.values",
	default_status: "fields.status.default",
	labels: "fields.labels",
	types: "fields.type.values",
	priorities: "fields.priority.values",
	projects: "fields.project.values",
	default_assignee: "fields.assignee.default",
	default_reporter: "users.default",
	definition_of_done: "sections",
};
export const FIELD_ATTRIBUTES = new Set([
	"type",
	"label",
	"description",
	"core",
	"managed",
	"hidden",
	"required",
	"default",
	"values",
	"outcomes",
	"outcome_date",
	"outcome_clears",
	"lang",
	"translation_of",
	"track_changes",
	"overdue_when",
	"safe_days",
	"warning_days",
	"scope",
	"prefixes",
	"pad",
	"assign_when",
]);
export const SECTION_ATTRIBUTES = new Set([
	"kind",
	"title",
	"description",
	"lang",
	"translation_of",
	"required",
	"track_changes",
]);
export const USER_ATTRIBUTES = new Set(["handle", "name", "initials", "default"]);
/** Settings each view accepts under `ui`, by their current names; validateUi also maps the older names. */
export const UI_ATTRIBUTES = {
	task_filters: [],
	board: ["card_fields", "card_id_field", "user_display", "filters"],
	task_list: ["frozen_columns", "columns", "user_display", "filters"],
	statistics: ["filters"],
	milestone_tasks: ["columns", "user_display"],
	task_detail: ["field_order", "field_sections", "header"],
} as const;
export const HEADER_ATTRIBUTES = new Set(["reference_field", "fields", "parent_fields"]);
const FIELD_ID = /^[a-z][a-z0-9_]{0,39}$/;
const USER_HANDLE = /^@[A-Za-z0-9._-]+$/;
const LANGUAGE_TAG = /^[A-Za-z]{2,8}(?:-[A-Za-z0-9]{1,8})*$/;

function record(value: unknown): Record<string, unknown> | null {
	return value !== null && typeof value === "object" && !Array.isArray(value)
		? (value as Record<string, unknown>)
		: null;
}

function stringArray(value: unknown): value is string[] {
	return Array.isArray(value) && value.every((item) => typeof item === "string");
}

function addUnknownAttributes(
	value: Record<string, unknown>,
	allowed: Set<string>,
	key: string,
	issues: SchemaIssue[],
): void {
	for (const attribute of Object.keys(value)) {
		if (!allowed.has(attribute)) issues.push({ key: `${key}.${attribute}`, message: "Unknown attribute" });
	}
}

function validateTranslation(
	id: string,
	definition: { translation_of?: string; lang?: string },
	definitions: Record<string, { type?: string; kind?: string; translation_of?: string }>,
	kind: "field" | "section",
	issues: SchemaIssue[],
): void {
	if (definition.lang !== undefined && (typeof definition.lang !== "string" || !LANGUAGE_TAG.test(definition.lang))) {
		issues.push({ key: `${kind}s.${id}.lang`, message: "Expected a BCP-47 language tag" });
	}
	if (definition.translation_of === undefined) return;
	if (
		typeof definition.translation_of !== "string" ||
		!definitions[definition.translation_of] ||
		definition.translation_of === id
	) {
		issues.push({ key: `${kind}s.${id}.translation_of`, message: "Expected another declared key" });
		return;
	}
	const target = definitions[definition.translation_of];
	if (target?.[kind === "field" ? "type" : "kind"] !== definitions[id]?.[kind === "field" ? "type" : "kind"]) {
		issues.push({
			key: `${kind}s.${id}.translation_of`,
			message: `Translation must have the same ${kind === "field" ? "type" : "kind"}`,
		});
	}
	if (!definition.lang) issues.push({ key: `${kind}s.${id}.lang`, message: "A translation needs a language tag" });
}

function validDate(value: string): boolean {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
	const date = new Date(`${value}T00:00:00Z`);
	return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

function validDefault(field: SchemaField, value: unknown, users: SchemaUser[]): boolean {
	const handleAllowed = (handle: unknown) =>
		typeof handle === "string" &&
		USER_HANDLE.test(handle) &&
		(users.length === 0 || users.some((user) => user.handle === handle));
	switch (field.type) {
		case "bool":
			return typeof value === "boolean";
		case "number":
			return typeof value === "number" && Number.isFinite(value);
		case "date":
			return typeof value === "string" && validDate(value);
		case "datetime":
			return (
				typeof value === "string" &&
				(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(value) || /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(value))
			);
		case "enum":
			return (
				typeof value === "string" && (field.values ?? []).some((item) => item.toLowerCase() === value.toLowerCase())
			);
		case "multi-enum":
			return (
				stringArray(value) &&
				value.every((item) => (field.values ?? []).some((allowed) => allowed.toLowerCase() === item.toLowerCase()))
			);
		case "string-list":
			return stringArray(value);
		case "user":
			return handleAllowed(value);
		case "user-list":
			return Array.isArray(value) && value.every(handleAllowed);
		case "task-ref-list":
			return stringArray(value);
		case "id":
		case "text":
		case "sequence":
		case "task-ref":
		case "milestone-ref":
			return typeof value === "string";
	}
}

function validateCondition(
	value: unknown,
	path: string,
	fields: Record<string, SchemaField>,
	users: SchemaUser[],
	issues: SchemaIssue[],
): void {
	const conditions = record(value);
	if (!conditions) {
		issues.push({ key: path, message: "Expected a mapping of field keys to allowed values" });
		return;
	}
	for (const [key, raw] of Object.entries(conditions)) {
		const field = fields[key];
		if (!field || !["enum", "multi-enum", "bool", "user-list"].includes(field.type)) {
			issues.push({ key: `${path}.${key}`, message: "Condition field must be an enum, multi-enum, bool or user-list" });
			continue;
		}
		const values = Array.isArray(raw) ? raw : [raw];
		if (!values.length) issues.push({ key: `${path}.${key}`, message: "Expected at least one value" });
		for (const item of values) {
			const valid =
				field.type === "bool"
					? typeof item === "boolean"
					: typeof item === "string" &&
						(field.type === "user-list"
							? USER_HANDLE.test(item) && (users.length === 0 || users.some((user) => user.handle === item))
							: field.values?.includes(item));
			if (!valid) issues.push({ key: `${path}.${key}`, message: `Invalid condition value: ${String(item)}` });
		}
	}
}

function validateUsers(value: unknown, issues: SchemaIssue[]): SchemaUser[] {
	if (!Array.isArray(value)) {
		issues.push({ key: "users", message: "Expected a list" });
		return [];
	}
	const users: SchemaUser[] = [];
	for (const [index, raw] of value.entries()) {
		const item = record(raw);
		if (!item) {
			issues.push({ key: `users.${index}`, message: "Expected a user object" });
			continue;
		}
		addUnknownAttributes(item, USER_ATTRIBUTES, `users.${index}`, issues);
		if (typeof item.handle !== "string" || !USER_HANDLE.test(item.handle))
			issues.push({
				key: `users.${index}.handle`,
				message: "Expected @ followed by letters, numbers, dot, underscore or hyphen",
			});
		if (typeof item.name !== "string" || !item.name.trim())
			issues.push({ key: `users.${index}.name`, message: "Expected a nonempty name" });
		if (
			item.initials !== undefined &&
			(typeof item.initials !== "string" || !item.initials.trim() || [...item.initials.trim()].length > 3)
		)
			issues.push({ key: `users.${index}.initials`, message: "Expected one to three characters" });
		if (item.default !== undefined && typeof item.default !== "boolean")
			issues.push({ key: `users.${index}.default`, message: "Expected true or false" });
		users.push(item as unknown as SchemaUser);
	}
	if (users.length > 0 && users.filter((user) => user.default === true).length !== 1)
		issues.push({ key: "users", message: "Exactly one user must have default: true" });
	const handles = users.map((user) => user.handle);
	if (new Set(handles).size !== handles.length) issues.push({ key: "users", message: "User handles must be unique" });
	return users;
}

function validateFields(value: unknown, users: SchemaUser[], issues: SchemaIssue[]): Record<string, SchemaField> {
	const source = record(value);
	if (!source) {
		issues.push({ key: "fields", message: "Expected a mapping" });
		return {};
	}
	const fields: Record<string, SchemaField> = {};
	for (const [key, raw] of Object.entries(source)) {
		const item = record(raw);
		if (!item) {
			issues.push({ key: `fields.${key}`, message: "Expected a field definition" });
			continue;
		}
		addUnknownAttributes(item, FIELD_ATTRIBUTES, `fields.${key}`, issues);
		if (!CORE_FIELD_TYPES[key] && !FIELD_ID.test(key))
			issues.push({ key: `fields.${key}`, message: "Custom field key must match ^[a-z][a-z0-9_]{0,39}$" });
		if (!FIELD_TYPES.includes(item.type as FieldType))
			issues.push({ key: `fields.${key}.type`, message: `Expected one of ${FIELD_TYPES.join(", ")}` });
		const coreType = CORE_FIELD_TYPES[key];
		if (coreType && item.core !== true)
			issues.push({ key: `fields.${key}.core`, message: "Persisted core field must have core: true" });
		if (coreType && item.type !== coreType)
			issues.push({ key: `fields.${key}.type`, message: `Core field type must be ${coreType}` });
		if (!coreType && item.core === true)
			issues.push({ key: `fields.${key}.core`, message: "Only built-in fields can be core" });
		if (MANAGED_CORE_FIELDS.has(key) && item.managed !== true)
			issues.push({ key: `fields.${key}.managed`, message: "This field must be managed" });
		if (!coreType && item.managed === true)
			issues.push({ key: `fields.${key}.managed`, message: "Managed fields must be core" });
		for (const flag of ["core", "managed", "hidden", "required", "track_changes"]) {
			if (item[flag] !== undefined && typeof item[flag] !== "boolean")
				issues.push({ key: `fields.${key}.${flag}`, message: "Expected true or false" });
		}
		for (const attribute of ["label", "description", "lang", "translation_of"]) {
			if (item[attribute] !== undefined && typeof item[attribute] !== "string")
				issues.push({ key: `fields.${key}.${attribute}`, message: "Expected text" });
		}
		if (item.type === "enum" || item.type === "multi-enum") {
			if (!stringArray(item.values) || (item.values.length === 0 && key !== "project"))
				issues.push({ key: `fields.${key}.values`, message: "Expected a nonempty list of allowed values" });
			else if (new Set(item.values.map((value) => value.toLowerCase())).size !== item.values.length)
				issues.push({ key: `fields.${key}.values`, message: "Values must be unique ignoring case" });
		} else if (key === "labels" && item.type === "string-list" && item.values !== undefined) {
			if (!stringArray(item.values))
				issues.push({ key: `fields.${key}.values`, message: "Expected a list of label suggestions" });
		} else if (item.values !== undefined)
			issues.push({ key: `fields.${key}.values`, message: "Only enum fields can have values" });
		if (item.outcomes !== undefined) {
			if (key !== "status") issues.push({ key: `fields.${key}.outcomes`, message: "Only status can declare outcomes" });
			if (!stringArray(item.outcomes) || item.outcomes.length === 0 || item.outcomes.some((value) => !value.trim()))
				issues.push({ key: `fields.${key}.outcomes`, message: "Expected a nonempty list of outcomes" });
			else if (new Set(item.outcomes.map((value) => value.toLowerCase())).size !== item.outcomes.length)
				issues.push({ key: `fields.${key}.outcomes`, message: "Outcomes must be unique ignoring case" });
		}
		if (item.outcome_date !== undefined && (key !== "status" || typeof item.outcome_date !== "boolean"))
			issues.push({
				key: `fields.${key}.outcome_date`,
				message: "Only status can configure outcome_date as true or false",
			});
		if (key === "status" && item.outcome_date === true && item.outcomes === undefined)
			issues.push({ key: "fields.status.outcome_date", message: "outcome_date requires outcomes" });
		if (item.outcome_clears !== undefined) {
			if (key !== "status")
				issues.push({ key: `fields.${key}.outcome_clears`, message: "Only status can declare outcome_clears" });
			if (!stringArray(item.outcome_clears) || item.outcome_clears.some((value) => !value.trim()))
				issues.push({ key: `fields.${key}.outcome_clears`, message: "Expected a list of field keys" });
			else if (new Set(item.outcome_clears).size !== item.outcome_clears.length)
				issues.push({ key: `fields.${key}.outcome_clears`, message: "Field keys must be unique" });
			if (key === "status" && !item.outcomes)
				issues.push({ key: "fields.status.outcome_clears", message: "outcome_clears requires outcomes" });
		}
		fields[key] = item as unknown as SchemaField;
	}
	for (const [key, type] of Object.entries(CORE_FIELD_TYPES)) {
		if (!fields[key]) issues.push({ key: `fields.${key}`, message: `Missing core field (${type})` });
	}
	for (const [key, field] of Object.entries(fields)) {
		validateTranslation(key, field, fields, "field", issues);
		if (field.overdue_when !== undefined) {
			if (field.type !== "date")
				issues.push({ key: `fields.${key}.overdue_when`, message: "Only date fields can declare overdue_when" });
			validateCondition(field.overdue_when, `fields.${key}.overdue_when`, fields, users, issues);
		}
		for (const name of ["safe_days", "warning_days"] as const) {
			const days = field[name];
			if (days === undefined) continue;
			if (field.type !== "date" || !field.overdue_when)
				issues.push({
					key: `fields.${key}.${name}`,
					message: `Only date fields with overdue_when can declare ${name}`,
				});
			else if (typeof days !== "number" || !Number.isInteger(days) || days < 0)
				issues.push({ key: `fields.${key}.${name}`, message: "Days must be a whole number, 0 or more" });
		}
		const { safe, warning } = deadlineDays(field);
		if (field.overdue_when && typeof safe === "number" && typeof warning === "number" && warning > safe)
			issues.push({ key: `fields.${key}.warning_days`, message: "warning_days cannot be more than safe_days" });
		if (field.type === "sequence") {
			if (field.default !== undefined)
				issues.push({
					key: `fields.${key}.default`,
					message: "Sequence references are assigned on save and cannot have a default",
				});
			const scope = typeof field.scope === "string" ? fields[field.scope] : undefined;
			if (!scope || scope.type !== "enum")
				issues.push({ key: `fields.${key}.scope`, message: "Scope must name an enum field" });
			const prefixes = record(field.prefixes);
			if (
				!prefixes ||
				!scope ||
				Object.keys(prefixes).length !== (scope.values ?? []).length ||
				(scope.values ?? []).some((value) => !Object.hasOwn(prefixes, value))
			)
				issues.push({ key: `fields.${key}.prefixes`, message: "Prefixes must cover every scope value" });
			if (prefixes) {
				const values = Object.values(prefixes);
				if (values.some((value) => typeof value !== "string" || !/^[A-Z][A-Z0-9]{1,9}$/.test(value)))
					issues.push({ key: `fields.${key}.prefixes`, message: "Prefixes must match ^[A-Z][A-Z0-9]{1,9}$" });
				if (new Set(values).size !== values.length)
					issues.push({ key: `fields.${key}.prefixes`, message: "Prefixes must be unique" });
			}
			if (typeof field.pad !== "number" || !Number.isInteger(field.pad) || field.pad < 1 || field.pad > 6)
				issues.push({ key: `fields.${key}.pad`, message: "Padding must be an integer from 1 to 6" });
			if (field.assign_when !== undefined)
				validateCondition(field.assign_when, `fields.${key}.assign_when`, fields, users, issues);
		} else if (
			field.scope !== undefined ||
			field.prefixes !== undefined ||
			field.pad !== undefined ||
			field.assign_when !== undefined
		) {
			issues.push({ key: `fields.${key}`, message: "Sequence attributes require type: sequence" });
		}
		if (field.default !== undefined && !validDefault(field, field.default, users))
			issues.push({ key: `fields.${key}.default`, message: `Invalid default for ${field.type}` });
		if (field.required && field.default === "")
			issues.push({ key: `fields.${key}.default`, message: "Required field cannot default to empty text" });
	}
	return fields;
}

function validateSections(value: unknown, issues: SchemaIssue[]): Record<string, SchemaSection> {
	const source = record(value);
	if (!source) {
		issues.push({ key: "sections", message: "Expected a mapping" });
		return {};
	}
	const sections: Record<string, SchemaSection> = {};
	for (const [key, raw] of Object.entries(source)) {
		const item = record(raw);
		if (!item) {
			issues.push({ key: `sections.${key}`, message: "Expected a section definition" });
			continue;
		}
		addUnknownAttributes(item, SECTION_ATTRIBUTES, `sections.${key}`, issues);
		if (!FIELD_ID.test(key))
			issues.push({ key: `sections.${key}`, message: "Section ID must match ^[a-z][a-z0-9_]{0,39}$" });
		if (!(SECTION_KINDS as readonly string[]).includes(String(item.kind)))
			issues.push({
				key: `sections.${key}.kind`,
				message: "Expected markdown, checklist, update or history (log is a legacy update)",
			});
		if (typeof item.title !== "string" || !item.title.trim())
			issues.push({ key: `sections.${key}.title`, message: "Expected a nonempty title" });
		if (item.required !== undefined && typeof item.required !== "boolean")
			issues.push({ key: `sections.${key}.required`, message: "Expected true or false" });
		if (item.track_changes !== undefined) {
			if (typeof item.track_changes !== "boolean")
				issues.push({ key: `sections.${key}.track_changes`, message: "Expected true or false" });
			else if (item.kind !== "checklist")
				issues.push({ key: `sections.${key}.track_changes`, message: "Only checklists can track changes" });
		}
		if (item.description !== undefined && typeof item.description !== "string")
			issues.push({ key: `sections.${key}.description`, message: "Expected text" });
		sections[key] = item as unknown as SchemaSection;
	}
	for (const [key, section] of Object.entries(sections)) validateTranslation(key, section, sections, "section", issues);
	if (Object.values(sections).filter((section) => section.kind === "update" || section.kind === "log").length > 1)
		issues.push({ key: "sections", message: "Declare only one update section" });
	if (Object.values(sections).filter((section) => section.kind === "history").length > 1)
		issues.push({ key: "sections", message: "Declare only one history section" });
	return sections;
}

function validateArea(
	source: Record<string, unknown> | null,
	path: string,
	name: string,
	fields: Record<string, SchemaField>,
	issues: SchemaIssue[],
	filter = false,
): string[] {
	const value = source?.[name];
	if (!stringArray(value)) {
		issues.push({ key: `${path}.${name}`, message: "Expected a list of field keys" });
		return [];
	}
	if (new Set(value).size !== value.length)
		issues.push({ key: `${path}.${name}`, message: "Field keys must not repeat" });
	for (const key of value) {
		const field = fields[key];
		// A filter list may also hold overdue and the older exclude_status, which stands for status.
		if (filter && (key === "overdue" || key === "exclude_status")) continue;
		if (!field) issues.push({ key: `${path}.${name}`, message: `Unknown field ${key}` });
		else if (path === "ui.board" && name === "card_fields" && (key === "id" || key === "title"))
			issues.push({ key: `${path}.${name}`, message: `${key} is always shown and must not be listed` });
		else if (
			field.hidden &&
			!(
				(name === "columns" || name === "frozen_columns") &&
				key === "id" &&
				(path === "ui.task_list" || path === "ui.milestone_tasks")
			)
		)
			issues.push({ key: `${path}.${name}`, message: `Hidden field ${key} cannot appear here` });
		else if (filter && !FILTERABLE_TYPES.has(field.type))
			issues.push({ key: `${path}.${name}`, message: `Field ${key} (${field.type}) cannot be filtered here` });
	}
	return value;
}

/** `fields` takes groups of field keys, or one flat list for a single group. */
function validateHeader(
	value: unknown,
	fields: Record<string, SchemaField>,
	issues: SchemaIssue[],
	validateReference: (reference: unknown, key: string) => void,
): TaskDetailHeader | undefined {
	if (value === undefined) return undefined;
	const path = "ui.task_detail.header";
	const header = record(value);
	if (!header) {
		issues.push({ key: path, message: "Expected a mapping" });
		return undefined;
	}
	addUnknownAttributes(header, HEADER_ATTRIBUTES, path, issues);
	validateReference(header.reference_field, `${path}.reference_field`);
	const rawGroups = header.fields ?? [];
	const nested = Array.isArray(rawGroups) && rawGroups.some(Array.isArray);
	if (!Array.isArray(rawGroups) || (nested && !rawGroups.every(Array.isArray)))
		issues.push({ key: `${path}.fields`, message: "Expected a list of field keys, or a list of such lists" });
	const groups = (Array.isArray(rawGroups) ? (nested ? rawGroups : [rawGroups]) : [])
		.filter(Array.isArray)
		.map((group, index) =>
			nested
				? validateArea({ [index]: group }, `${path}.fields`, String(index), fields, issues)
				: validateArea({ fields: group }, path, "fields", fields, issues),
		)
		.filter((group) => group.length > 0);
	const listed = groups.flat();
	if (new Set(listed).size !== listed.length)
		issues.push({ key: `${path}.fields`, message: "Field keys must not repeat across groups" });
	for (const key of listed)
		if (key === "id" || key === "title")
			issues.push({ key: `${path}.fields`, message: `${key} is always shown in the title row and must not be listed` });
	const parentFields =
		header.parent_fields === undefined ? [] : validateArea(header, path, "parent_fields", fields, issues);
	return {
		...(typeof header.reference_field === "string" ? { reference_field: header.reference_field } : {}),
		fields: groups,
		parent_fields: parentFields,
	};
}

function validateUi(value: unknown, fields: Record<string, SchemaField>, issues: SchemaIssue[]): TaskSchema["ui"] {
	const source = record(value);
	if (!source) issues.push({ key: "ui", message: "Expected a mapping" });
	if (source)
		addUnknownAttributes(source, new Set([...Object.keys(UI_ATTRIBUTES), "milestones", "detail"]), "ui", issues);
	const board = record(source?.board);
	const taskList = record(source?.task_list);
	const statistics = record(source?.statistics);
	// task_filters is the list of every view without a `filters` list of its own; with neither, a view offers every
	// field with values to pick.
	const filterList = (area: Record<string, unknown> | null | undefined, path: string, name: string) => {
		if (area?.[name] === undefined) return undefined;
		const keys = validateArea(area, path, name, fields, issues, true);
		if (keys.includes("overdue") && !Object.values(fields).some((field) => field.type === "date" && field.overdue_when))
			issues.push({ key: `${path}.${name}`, message: "Overdue requires a date field with overdue_when" });
		return keys;
	};
	const taskFilters = filterList(source, "ui", "task_filters");
	const boardFilters = filterList(board, "ui.board", "filters");
	const taskListFilters = filterList(taskList, "ui.task_list", "filters");
	const statisticsFilters = filterList(statistics, "ui.statistics", "filters");
	const milestoneTasks = record(source?.milestone_tasks ?? source?.milestones);
	const taskDetail = record(source?.task_detail ?? source?.detail);
	const pick = (area: Record<string, unknown> | null, current: string, former: string, path: string): unknown => {
		if (area && Object.hasOwn(area, current) && Object.hasOwn(area, former))
			issues.push({ key: `${path}.${current}`, message: `Use either ${current} or ${former}, not both` });
		return area?.[current] ?? area?.[former];
	};
	if (source?.milestone_tasks !== undefined && source.milestones !== undefined)
		issues.push({ key: "ui.milestone_tasks", message: "Use either milestone_tasks or milestones, not both" });
	if (source?.task_detail !== undefined && source.detail !== undefined)
		issues.push({ key: "ui.task_detail", message: "Use either task_detail or detail, not both" });
	for (const [name, area, attributes] of [
		["board", board, [...UI_ATTRIBUTES.board, "card", "card_id"]],
		["task_list", taskList, UI_ATTRIBUTES.task_list],
		["statistics", statistics, UI_ATTRIBUTES.statistics],
		[
			"milestone_tasks",
			milestoneTasks,
			source?.milestone_tasks === undefined ? ["row"] : UI_ATTRIBUTES.milestone_tasks,
		],
		["task_detail", taskDetail, source?.task_detail === undefined ? ["order", "header"] : UI_ATTRIBUTES.task_detail],
	] as const) {
		if (!area && !(name === "statistics" && source?.statistics === undefined))
			issues.push({ key: `ui.${name}`, message: "Expected a mapping" });
		else if (area) addUnknownAttributes(area, new Set(attributes), `ui.${name}`, issues);
	}
	const cardId = pick(board, "card_id_field", "card_id", "ui.board");
	const userDisplay = (area: Record<string, unknown> | null, path: string): { user_display?: UserDisplay } => {
		const value = area?.user_display;
		if (value === undefined) return {};
		if (value === "name" || value === "initials") return { user_display: value };
		issues.push({ key: `${path}.user_display`, message: "Expected name or initials" });
		return {};
	};
	const sectionDefinitions = taskDetail?.field_sections;
	const fieldSections: Array<{ title: string; fields: string[] }> = [];
	if (sectionDefinitions !== undefined) {
		if (taskDetail?.field_order !== undefined)
			issues.push({ key: "ui.task_detail", message: "Use either field_order or field_sections, not both" });
		if (!Array.isArray(sectionDefinitions))
			issues.push({ key: "ui.task_detail.field_sections", message: "Expected a list of named field sections" });
		else {
			for (const [index, raw] of sectionDefinitions.entries()) {
				const entry = record(raw);
				const path = `ui.task_detail.field_sections.${index}`;
				if (!entry) {
					issues.push({ key: path, message: "Expected a mapping" });
					continue;
				}
				addUnknownAttributes(entry, new Set(["title", "fields"]), path, issues);
				if (typeof entry.title !== "string" || !entry.title.trim())
					issues.push({ key: `${path}.title`, message: "Expected a nonempty title" });
				fieldSections.push({
					title: typeof entry.title === "string" ? entry.title : "",
					fields: validateArea(entry, path, "fields", fields, issues),
				});
			}
			const listed = fieldSections.flatMap((section) => section.fields);
			if (new Set(listed).size !== listed.length)
				issues.push({ key: "ui.task_detail.field_sections", message: "Field keys must not repeat across sections" });
		}
	}
	const frozenColumns =
		taskList?.frozen_columns === undefined
			? []
			: validateArea(taskList, "ui.task_list", "frozen_columns", fields, issues);
	const taskListColumns = validateArea(taskList, "ui.task_list", "columns", fields, issues);
	for (const key of frozenColumns) {
		if (taskListColumns.includes(key))
			issues.push({
				key: "ui.task_list.frozen_columns",
				message: `Field ${key} must appear in either frozen_columns or columns, not both`,
			});
	}
	const validateReference = (reference: unknown, key: string) => {
		if (reference === undefined) return;
		if (typeof reference !== "string" || !reference || !fields[reference])
			issues.push({ key, message: "Expected a declared sequence field key" });
		else if (fields[reference].hidden || fields[reference].type !== "sequence")
			issues.push({ key, message: "Field must be a visible sequence" });
	};
	validateReference(cardId, "ui.board.card_id_field");
	const header = validateHeader(taskDetail?.header, fields, issues, validateReference);
	return {
		...(taskFilters ? { task_filters: taskFilters } : {}),
		board: {
			card_fields: validateArea(
				{ card_fields: pick(board, "card_fields", "card", "ui.board") },
				"ui.board",
				"card_fields",
				fields,
				issues,
			),
			...(typeof cardId === "string" ? { card_id_field: cardId } : {}),
			...userDisplay(board, "ui.board"),
			...(boardFilters ? { filters: boardFilters } : {}),
		},
		task_list: {
			frozen_columns: frozenColumns,
			columns: taskListColumns,
			...userDisplay(taskList, "ui.task_list"),
			...(taskListFilters ? { filters: taskListFilters } : {}),
		},
		...(statisticsFilters ? { statistics: { filters: statisticsFilters } } : {}),
		milestone_tasks: {
			columns: validateArea(
				{ columns: source?.milestone_tasks === undefined ? milestoneTasks?.row : milestoneTasks?.columns },
				"ui.milestone_tasks",
				"columns",
				fields,
				issues,
			),
			...userDisplay(milestoneTasks, "ui.milestone_tasks"),
		},
		task_detail: {
			field_order: validateArea(
				{
					field_order:
						sectionDefinitions === undefined
							? source?.task_detail === undefined
								? taskDetail?.order
								: taskDetail?.field_order
							: [],
				},
				"ui.task_detail",
				"field_order",
				fields,
				issues,
			),
			...(sectionDefinitions !== undefined ? { field_sections: fieldSections } : {}),
			...(header ? { header } : {}),
		},
	};
}

export function parseTaskSchema(content: string, path?: string): TaskSchema {
	let data: unknown;
	try {
		data = matter(`---\n${content.replace(/\n?$/, "\n")}---\n`).data;
	} catch (error) {
		throw new TaskSchemaError([{ key: "yaml", message: error instanceof Error ? error.message : String(error) }], path);
	}
	const source = record(data);
	if (!source) throw new TaskSchemaError([{ key: "root", message: "Expected a YAML mapping" }], path);
	const issues: SchemaIssue[] = [];
	for (const key of Object.keys(source)) {
		if (!["users", "fields", "sections", "ui"].includes(key)) issues.push({ key, message: "Unknown top-level key" });
	}
	const users = validateUsers(source.users, issues);
	const fields = validateFields(source.fields, users, issues);
	const status = fields.status;
	for (const key of Array.isArray(status?.outcome_clears) ? status.outcome_clears : []) {
		const field = fields[key];
		if (!field) issues.push({ key: "fields.status.outcome_clears", message: `Unknown field ${key}` });
		else if (field.required || field.managed || field.type === "sequence" || key === "status")
			issues.push({ key: "fields.status.outcome_clears", message: `Field ${key} cannot be cleared` });
	}
	if (Array.isArray(status?.outcomes) && status.outcomes.length > 0) {
		for (const key of ["outcome", "outcome_date"]) {
			if (fields[key]) issues.push({ key: `fields.${key}`, message: "Reserved for status outcomes" });
		}
		if (!fields.outcome)
			fields.outcome = { type: "enum", label: "Outcome", values: status.outcomes, track_changes: status.track_changes };
		if (status.outcome_date === true && !fields.outcome_date)
			fields.outcome_date = { type: "date", label: "Outcome date", managed: true };
	}
	const sections = validateSections(source.sections, issues);
	const ui = validateUi(source.ui, fields, issues);
	if (fields.outcome) {
		const target =
			ui.task_detail.field_sections?.find((section) => section.fields.includes("status"))?.fields ??
			ui.task_detail.field_order;
		const index = target.indexOf("status");
		const listed = ui.task_detail.field_sections?.flatMap((section) => section.fields) ?? ui.task_detail.field_order;
		const additions = ["outcome", ...(fields.outcome_date ? ["outcome_date"] : [])].filter(
			(key) => !listed.includes(key),
		);
		if (index >= 0) target.splice(index + 1, 0, ...additions);
	}
	if (issues.length) throw new TaskSchemaError(issues, path);
	return { users, fields, sections, ui };
}

export function loadTaskSchema(backlogDir: string, configPath = join(backlogDir, "config.yml")): TaskSchema {
	const schemaPath = join(backlogDir, "task-schema.yml");
	const oldPath = join(backlogDir, "fields.yml");
	if (existsSync(oldPath))
		throw new TaskSchemaError(
			[{ key: "fields.yml", message: "Replace fields.yml with task-schema.yml; automatic migration is not supported" }],
			oldPath,
		);
	if (existsSync(configPath)) {
		const config = readFileSync(configPath, "utf8");
		const lines = config.split(/\r?\n/).map((line) => line.trimStart());
		const leftovers = Object.entries(MOVED_CONFIG_KEYS).filter(([key]) =>
			lines.some((line) => line.startsWith(`${key}:`)),
		);
		if (leftovers.length)
			throw new TaskSchemaError(
				leftovers.map(([key, home]) => ({ key, message: `Move this config.yml key to task-schema.yml ${home}` })),
				configPath,
			);
	}
	if (!existsSync(schemaPath)) return getDefaultTaskSchema();
	return parseTaskSchema(readFileSync(schemaPath, "utf8"), schemaPath);
}

// Keep the schema's core registry tied to the serializer, not a copied plan list.
export function assertCoreRegistryMatchesSerializer(): void {
	const persisted = Object.keys(taskFrontmatter({} as Task));
	const declared = Object.keys(CORE_FIELD_TYPES).filter((key) => key !== "branch");
	const missing = persisted.filter((key) => !declared.includes(key));
	const extra = declared.filter((key) => !persisted.includes(key));
	if (missing.length || extra.length)
		throw new Error(
			`Core field registry differs from taskFrontmatter: missing ${missing.join(", ")}; extra ${extra.join(", ")}`,
		);
}
