import { useCallback, useMemo } from "react";
import type { Task } from "../../types/index.ts";
import { collectAvailableLabels } from "../../utils/label-filter.ts";
import {
	type FilterView,
	filterChoices,
	filterKeys,
	readTaskFilters,
	type TaskFilter,
	writeTaskFilters,
} from "../../utils/task-filters.ts";
import { useSchema } from "../components/schema/SchemaProvider.tsx";
import { useSharedFilterParams } from "../components/schema/useSharedFilterParams.ts";

/** The view's task filters, kept in the URL and carried between views, with the values each filter offers. */
export function useTaskFilters(view: FilterView, tasks: Task[], availableLabels: string[] = []) {
	const { schema, registry } = useSchema();
	const [params, setParams] = useSharedFilterParams();
	const keys = useMemo(() => filterKeys(schema, view), [schema, view]);
	const labels = useMemo(() => collectAvailableLabels(tasks, availableLabels), [tasks, availableLabels]);
	const choices = useCallback(
		(key: string): string[] => (key === "labels" ? labels : filterChoices(registry, tasks, key)),
		[labels, registry, tasks],
	);
	const filters = useMemo(() => readTaskFilters(params, schema, view, choices), [params, schema, view, choices]);
	const setFilters = useCallback(
		(next: TaskFilter[]) => setParams((current) => writeTaskFilters(current, schema, view, next), { replace: true }),
		[setParams, schema, view],
	);
	return { keys, filters, setFilters, choices };
}
