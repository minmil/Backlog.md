import type { FieldRegistry, FieldValue } from "../schema/field-registry.ts";
import type { TaskSchema } from "../schema/types.ts";
import type { Task } from "../types/index.ts";

/**
 * One task filter: a field, "is" (the task has any of the values) or "is not" (it has none of them), and the values.
 * The board, All Tasks and Statistics, in the browser, on the server and in an exported snapshot, all read filters
 * from the same URL parameters and match them with `taskMatchesFilters`. The deadline filter, `due`, holds one
 * `Deadline` and is offered by every view when a date field has an overdue rule.
 */
export interface TaskFilter {
	key: string;
	not: boolean;
	values: string[];
}

/** The value that stands for an empty field: no milestone, no assignee. */
export const NO_VALUE = "__none";
/** The deadline filter's key and URL parameter. */
export const DUE = "due";
/** Tasks past a date under its overdue rule, or those and the ones due within `DUE_SOON_DAYS` days under the same rule. */
export type Deadline = "soon" | "overdue";
export const DUE_SOON_DAYS = 7;
// The parameter, overdue=1, that earlier browser versions wrote for the overdue filter; read as due=overdue.
const OVERDUE = "overdue";

/** "Is not" values live under this prefix, which no field key can start with. */
const NOT_PREFIX = "not.";
/**
 * The pages' own URL parameters. A field with one of these keys is filtered under `field.<key>` instead: field keys
 * cannot hold a dot, so no filter parameter can be one of them.
 */
const PAGE_PARAMS = new Set(["lang", "lane", "highlight", DUE, OVERDUE]);
const FIELD_PREFIX = "field.";
// Parameter names and values that earlier browser versions wrote. They are read, never written.
const LEGACY_NAMES: Record<string, string[]> = {
	labels: ["label"],
	"not.status": ["excludeStatus", "excludeStatuses"],
};
const LEGACY_NO_VALUE = "__unassigned__";

const parameterNames = (key: string, not: boolean): string[] => {
	const name = not ? `${NOT_PREFIX}${key}` : PAGE_PARAMS.has(key) ? `${FIELD_PREFIX}${key}` : key;
	return [name, ...(LEGACY_NAMES[name] ?? [])];
};

/** The views that filter tasks; each offers its own `filters` list, or else the schema's `task_filters`. */
export type FilterView = "board" | "task_list" | "statistics";
const FILTER_VIEWS: FilterView[] = ["board", "task_list", "statistics"];
/** Field types whose values a filter offers as a list to tick by default; Labels is the one free list also offered. */
const PICK_TYPES = new Set(["enum", "multi-enum", "bool", "user", "user-list", "milestone-ref"]);

/**
 * The field keys a view filters on: the fields on its list that are not hidden. The older `exclude_status` entry stands
 * for status, whose filter can say "is not", and an `overdue` entry that names no field stands for the deadline filter,
 * which needs no entry. With no list, a view offers every field with values to pick, in the schema's order; the board
 * leaves out status, which is its columns.
 */
export function filterKeys(schema: TaskSchema, view: FilterView): string[] {
	const list =
		schema.ui[view]?.filters ??
		schema.ui.task_filters ??
		Object.entries(schema.fields)
			.filter(
				([key, field]) => (PICK_TYPES.has(field.type) || key === "labels") && !(view === "board" && key === "status"),
			)
			.map(([key]) => key);
	const keys = new Set(list.map((key) => (key === "exclude_status" ? "status" : key)));
	return [...keys].filter((key) => schema.fields[key] && !schema.fields[key].hidden);
}

/** Whether tasks can be overdue: a date field has an overdue rule, so every view offers the deadline filter. */
export function hasDeadlines(schema: TaskSchema): boolean {
	return Object.values(schema.fields).some((field) => field.type === "date" && field.overdue_when);
}

/**
 * Every URL parameter that can hold one of the view's filters, or with no view, one of any view's filters: a
 * selection carries to the views that list its field and waits, untouched, in those that do not.
 */
export function filterParamNames(schema: TaskSchema, view?: FilterView): string[] {
	const keys = new Set((view ? [view] : FILTER_VIEWS).flatMap((each) => filterKeys(schema, each)));
	return [
		...[...keys].flatMap((key) => [...parameterNames(key, false), ...parameterNames(key, true)]),
		...(hasDeadlines(schema) ? [DUE, OVERDUE] : []),
	];
}

/** The values a filter on this field can pick from: the declared ones, yes and no, or else those found on the tasks. */
export function filterChoices(registry: FieldRegistry, tasks: readonly Task[], key: string): string[] {
	const field = registry.schema.fields[key];
	if (!field) return [];
	if (field.values?.length) return field.values;
	if (field.type === "bool") return ["true", "false"];
	const found = new Map<string, string>();
	for (const task of tasks) {
		const value = registry.getField(task, key);
		for (const item of Array.isArray(value) ? value : [value]) {
			const text = typeof item === "number" ? String(item) : typeof item === "string" ? item : "";
			if (text && !found.has(text.toLowerCase())) found.set(text.toLowerCase(), text);
		}
	}
	return [...found.values()].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
}

/**
 * The view's filters in URL parameters. A value is spelled as the matching choice, ignoring case, and dropped when
 * the field declares its values and has no such value. A value that is not a choice and holds commas is split at
 * them, since older links joined several values with commas.
 */
export function readTaskFilters(
	params: URLSearchParams,
	schema: TaskSchema,
	view: FilterView,
	choices: (key: string) => readonly string[] = (key) => schema.fields[key]?.values ?? [],
): TaskFilter[] {
	const filters: TaskFilter[] = [];
	for (const key of filterKeys(schema, view)) {
		const options = choices(key);
		const closed = Boolean(schema.fields[key]?.values?.length);
		const choice = (value: string) => options.find((option) => option.toLowerCase() === value.toLowerCase());
		for (const not of [false, true]) {
			const values: string[] = [];
			for (const raw of parameterNames(key, not).flatMap((name) => params.getAll(name))) {
				const whole = raw.trim();
				const parts = choice(whole) || !whole.includes(",") ? [whole] : whole.split(",").map((part) => part.trim());
				for (const part of parts) {
					const value =
						part === LEGACY_NO_VALUE || part === NO_VALUE ? NO_VALUE : (choice(part) ?? (closed ? "" : part));
					if (value && !values.includes(value)) values.push(value);
				}
			}
			if (values.length) filters.push({ key, not, values });
		}
	}
	const deadline = params.get(DUE) ?? (params.get(OVERDUE) === "1" ? "overdue" : null);
	if (hasDeadlines(schema) && (deadline === "soon" || deadline === "overdue"))
		filters.push({ key: DUE, not: false, values: [deadline] });
	return filters;
}

/** The parameters with the view's filters replaced by `filters`; every other parameter, other views' too, stays. */
export function writeTaskFilters(
	params: URLSearchParams,
	schema: TaskSchema,
	view: FilterView,
	filters: readonly TaskFilter[],
): URLSearchParams {
	const next = new URLSearchParams(params);
	for (const name of filterParamNames(schema, view)) next.delete(name);
	for (const filter of filters) {
		if (filter.key === DUE) next.set(DUE, filter.values[0] ?? "");
		else for (const value of filter.values) next.append(parameterNames(filter.key, filter.not)[0] as string, value);
	}
	return next;
}

/**
 * Whether a task passes every filter. Text compares ignoring case, and a milestone through `canonicalMilestone`, so
 * a task that names its milestone by title still matches the milestone's ID.
 */
export function taskMatchesFilters(
	registry: FieldRegistry,
	task: Task,
	filters: readonly TaskFilter[],
	canonicalMilestone: (value: string) => string = (value) => value,
): boolean {
	return filters.every((filter) => {
		if (filter.key === DUE) {
			const days = filter.values[0] === "soon" ? DUE_SOON_DAYS : -1;
			return Object.keys(registry.schema.fields).some((key) => registry.isDueWithin(task, key, days));
		}
		if (!registry.schema.fields[filter.key]) return true;
		const hit = hasAnyValue(registry, task, filter, canonicalMilestone);
		return filter.not ? !hit : hit;
	});
}

function hasAnyValue(
	registry: FieldRegistry,
	task: Task,
	{ key, values }: TaskFilter,
	canonicalMilestone: (value: string) => string,
): boolean {
	if (values.includes(NO_VALUE) && registry.matches(task, { key, operator: "=", values: [], presence: "unset" }))
		return true;
	const wanted = values.filter((value) => value !== NO_VALUE);
	if (!wanted.length) return false;
	const actual = registry.getField(task, key);
	if (typeof actual === "string" || Array.isArray(actual)) {
		const normalize = (value: string) => (key === "milestone" ? canonicalMilestone(value) : value).toLowerCase();
		const present = new Set((Array.isArray(actual) ? actual : [actual]).map(normalize));
		return wanted.some((value) => present.has(normalize(value)));
	}
	const parsed = wanted.flatMap((value): FieldValue[] => {
		try {
			return [registry.parseInput(key, value)];
		} catch {
			return [];
		}
	});
	return registry.matches(task, { key, operator: "=", values: parsed });
}
