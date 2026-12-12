import { useCallback, useEffect, useMemo } from "react";
import { createSearchParams, useSearchParams } from "react-router-dom";
import { useSchema } from "./SchemaProvider.tsx";

const STORAGE_KEY = "backlog.taskFilters";

function parameterNames(keys: string[]): string[] {
	return keys.flatMap((key) =>
		key === "exclude_status" ? ["excludeStatus", "excludeStatuses"] : key === "labels" ? ["label", "labels"] : [key],
	);
}

function storedFilters(names: string[]): URLSearchParams {
	try {
		const saved = new URLSearchParams(window.localStorage.getItem(STORAGE_KEY) ?? "");
		return new URLSearchParams([...saved].filter(([key]) => names.includes(key)));
	} catch {
		return new URLSearchParams();
	}
}

function saveFilters(params: URLSearchParams, names: string[]): void {
	try {
		const filters = new URLSearchParams([...params].filter(([key]) => names.includes(key)));
		if (filters.size) window.localStorage.setItem(STORAGE_KEY, filters.toString());
		else window.localStorage.removeItem(STORAGE_KEY);
	} catch {
		/* Storage may be unavailable in an exported snapshot. */
	}
}

/** Keep the configured task filters through route changes; unrelated page parameters stay local to their route. */
export function useSharedFilterParams(): ReturnType<typeof useSearchParams> {
	const { schema } = useSchema();
	const [routeParams, setRouteParams] = useSearchParams();
	const names = useMemo(() => parameterNames(schema.ui.task_filters), [schema.ui.task_filters]);
	const savedString = storedFilters(names).toString();
	const routeHasFilters = names.some((key) => routeParams.has(key));
	const params = useMemo(() => {
		const saved = new URLSearchParams(savedString);
		if (routeHasFilters || !saved.size) return routeParams;
		const merged = new URLSearchParams(routeParams);
		for (const [key, value] of saved) merged.append(key, value);
		return merged;
	}, [routeParams, routeHasFilters, savedString]);

	useEffect(() => {
		if (routeHasFilters) {
			saveFilters(routeParams, names);
		} else if (savedString) {
			setRouteParams(params, { replace: true });
		}
	}, [routeHasFilters, routeParams, params, setRouteParams, names, savedString]);

	const setParams = useCallback<ReturnType<typeof useSearchParams>[1]>(
		(next, options) => {
			const current = new URLSearchParams(params);
			const updated = createSearchParams(typeof next === "function" ? next(current) : next);
			saveFilters(updated, names);
			setRouteParams(updated, options);
		},
		[params, names, setRouteParams],
	);
	return [params, setParams];
}
