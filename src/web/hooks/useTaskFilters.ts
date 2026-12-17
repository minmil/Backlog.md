import { useCallback, useMemo } from "react";
import type { Milestone, Task } from "../../types/index.ts";
import { collectAvailableLabels } from "../../utils/label-filter.ts";
import {
	type FilterView,
	filterChoices,
	filterKeys,
	NO_VALUE,
	OVERDUE,
	readTaskFilters,
	type TaskFilter,
	writeTaskFilters,
} from "../../utils/task-filters.ts";
import { useSchema } from "../components/schema/SchemaProvider.tsx";
import { useSharedFilterParams } from "../components/schema/useSharedFilterParams.ts";

export interface FilterOption {
	value: string;
	label: string;
}

export type TaskFilterState = ReturnType<typeof useTaskFilters>;

const NONE: never[] = [];

/**
 * The view's task filters, kept in the URL and carried between views, with each field's name and the values it offers.
 * People and milestones show by name; a person or milestone field also offers its empty value.
 */
export function useTaskFilters(
	view: FilterView,
	tasks: Task[],
	availableLabels: string[] = NONE,
	milestones: Milestone[] = NONE,
) {
	const { schema, registry } = useSchema();
	const [params, setParams] = useSharedFilterParams();
	const labels = useMemo(() => collectAvailableLabels(tasks, availableLabels), [tasks, availableLabels]);
	const choices = useCallback(
		(key: string): string[] => (key === "labels" ? labels : filterChoices(registry, tasks, key)),
		[labels, registry, tasks],
	);
	/** The view's filter fields that have values to pick. */
	const keys = useMemo(
		() => filterKeys(schema, view).filter((key) => key === OVERDUE || choices(key).length > 0),
		[schema, view, choices],
	);
	const filters = useMemo(() => readTaskFilters(params, schema, view, choices), [params, schema, view, choices]);
	const setFilters = useCallback(
		(next: TaskFilter[]) => setParams((current) => writeTaskFilters(current, schema, view, next), { replace: true }),
		[setParams, schema, view],
	);
	/** Replaces the field's filter, or removes it when `next` is null or has no values. */
	const setFilter = useCallback(
		(key: string, next: TaskFilter | null) =>
			setFilters([
				...filters.filter((filter) => filter.key !== key),
				...(next && (next.values.length > 0 || key === OVERDUE) ? [next] : []),
			]),
		[filters, setFilters],
	);
	const label = useCallback(
		(key: string) =>
			key === OVERDUE ? "Overdue" : (schema.fields[key]?.label ?? `${key.charAt(0).toUpperCase()}${key.slice(1)}`),
		[schema],
	);
	const options = useCallback(
		(key: string): FilterOption[] => {
			const type = schema.fields[key]?.type;
			const person = type === "user" || type === "user-list";
			const named = (value: string): string => {
				const lower = value.toLowerCase();
				if (type === "bool") return value === "true" ? "Yes" : "No";
				if (person) return schema.users.find((user) => user.handle.toLowerCase() === lower)?.name ?? value;
				if (type === "milestone-ref")
					return (
						milestones.find((each) => each.id.toLowerCase() === lower || each.title.toLowerCase() === lower)?.title ??
						value
					);
				return value;
			};
			const found = choices(key).map((value) => ({ value, label: named(value) }));
			if (type === "milestone-ref") found.sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }));
			const empty = person ? "Unassigned" : type === "milestone-ref" ? `No ${label(key).toLowerCase()}` : null;
			return empty ? [{ value: NO_VALUE, label: empty }, ...found] : found;
		},
		[schema, choices, milestones, label],
	);
	return { keys, filters, setFilters, setFilter, label, options };
}
