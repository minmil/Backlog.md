import { useMemo } from "react";
import type { FieldValue } from "../../../schema/field-registry.ts";
import type { Milestone, Task } from "../../../types/index.ts";
import { collectAvailableLabels } from "../../../utils/label-filter.ts";
import LabelFilterDropdown from "../LabelFilterDropdown.tsx";
import FieldFilter from "./FieldFilter.tsx";
import MilestonePicker from "./MilestonePicker.tsx";
import { useSchema } from "./SchemaProvider.tsx";
import { useSharedFilterParams } from "./useSharedFilterParams.ts";

interface Props {
	tasks: Task[];
	milestones?: Milestone[];
	availableLabels?: string[];
}

function selected(params: URLSearchParams, key: string, choices: string[]): string[] {
	const values = key === "status" ? params.getAll("status") : key === "exclude_status" ? [...params.getAll("excludeStatus"), ...params.getAll("excludeStatuses")] : key === "labels" ? [...params.getAll("label"), ...params.getAll("labels")] : [];
	const seen = new Set<string>();
	return values.flatMap((value) => value.split(",")).map((value) => value.trim()).filter(Boolean).map((value) => choices.find((choice) => choice.toLowerCase() === value.toLowerCase()) ?? value).filter((value) => {
		const normalized = value.toLowerCase();
		if (seen.has(normalized)) return false;
		seen.add(normalized);
		return true;
	});
}

export default function TaskFilterDock({ tasks, milestones = [], availableLabels = [] }: Props) {
	const { schema, registry } = useSchema();
	const [params, setParams] = useSharedFilterParams();
	const keys = schema.ui.task_filters.filter((key) => key === "exclude_status" || key === "overdue" || (schema.fields[key] && !schema.fields[key].hidden));
	const labels = useMemo(() => collectAvailableLabels(tasks, availableLabels), [tasks, availableLabels]);
	const selectedValues = (key: string) => selected(params, key, key === "status" || key === "exclude_status" ? schema.fields.status?.values ?? [] : labels);
	const optionsFor = (key: string) => {
		if (key === "labels") return labels;
		const field = schema.fields[key];
		if (field?.values?.length) return field.values;
		const values = tasks.flatMap((task) => {
			const value = registry.getField(task, key);
			return Array.isArray(value) ? value : typeof value === "string" ? [value] : [];
		});
		return [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b));
	};
	const valueFor = (key: string): FieldValue | null => {
		const field = schema.fields[key];
		if (key === "labels") return selectedValues(key);
		const raw = params.get(key);
		if (!raw) return null;
		if (field?.type === "string-list" || field?.type === "multi-enum" || field?.type === "user-list" && key !== "assignee") return raw.split(",").filter(Boolean);
		if (field?.type === "bool") return raw === "true";
		if (field?.type === "number") return Number(raw);
		return raw;
	};
	const change = (key: string, value: FieldValue | null) => {
		setParams((next) => {
			for (const name of key === "labels" ? ["label", "labels"] : key === "exclude_status" ? ["excludeStatus", "excludeStatuses"] : [key]) next.delete(name);
			if (Array.isArray(value)) {
				if (key === "status" || key === "exclude_status" || key === "labels") {
					for (const item of value) next.append(key === "labels" ? "label" : key === "exclude_status" ? "excludeStatus" : key, item);
				} else if (value.length) next.set(key, value.join(","));
			} else if (value !== null && value !== "") next.set(key, String(value));
			return next;
		}, { replace: true });
	};
	const activeCount = keys.filter((key) => key === "overdue" ? params.get("overdue") === "1" : key === "status" || key === "exclude_status" || key === "labels" ? selectedValues(key).length > 0 : valueFor(key) !== null).length;
	const reset = () => setParams((next) => {
		for (const key of keys) for (const name of key === "labels" ? ["label", "labels"] : key === "exclude_status" ? ["excludeStatus", "excludeStatuses"] : [key]) next.delete(name);
		return next;
	}, { replace: true });
	if (!keys.length) return null;
	return <section aria-label="Task filters" className="rounded-xl border border-gray-200 bg-white p-3 shadow-sm dark:border-gray-700 dark:bg-gray-800">
		<div className="mb-3 flex items-center justify-between gap-3">
			<div className="flex items-center gap-2 text-sm font-semibold text-gray-800 dark:text-gray-100">Filters {activeCount > 0 && <span className="rounded-full bg-blue-100 px-2 py-0.5 text-xs text-blue-700 dark:bg-blue-900/50 dark:text-blue-200">{activeCount} active</span>}</div>
			<button type="button" onClick={reset} disabled={activeCount === 0} className="rounded-lg border border-blue-300 bg-blue-50 px-3 py-1.5 text-sm font-semibold text-blue-700 hover:bg-blue-100 disabled:border-gray-200 disabled:bg-gray-50 disabled:text-gray-400 dark:border-blue-700 dark:bg-blue-950/50 dark:text-blue-200 dark:hover:bg-blue-900/60 dark:disabled:border-gray-700 dark:disabled:bg-gray-800 dark:disabled:text-gray-500">Reset filters</button>
		</div>
		<div className="flex flex-wrap items-center gap-2.5">
			{keys.map((key) => {
				if (key === "status" || key === "exclude_status") return <LabelFilterDropdown key={key} availableLabels={schema.fields.status?.values ?? []} selectedLabels={selectedValues(key)} onChange={(items) => change(key, items)} menuId={`task-filter-${key}`} label={key === "status" ? schema.fields.status?.label ?? "Status" : "Exclude status"} emptyLabel={key === "status" ? "All" : "None"} className="min-w-[180px]" />;
				if (key === "labels") return <LabelFilterDropdown key={key} availableLabels={labels} selectedLabels={selectedValues(key)} onChange={(items) => change(key, items)} menuId="task-filter-labels" />;
				if (key === "milestone") return <MilestonePicker key={key} fieldLabel={schema.fields.milestone?.label ?? "Milestone"} label={schema.fields.milestone?.label ?? "Milestone"} value={String(valueFor(key) ?? "")} onChange={(next) => change(key, next || null)} milestones={milestones} tasks={tasks} choices={[{ value: "", label: "All milestones" }, { value: "__none", label: "No milestone" }]} />;
				if (key === "overdue") return <label key={key} className="inline-flex h-10 items-center gap-2 rounded-lg border border-gray-300 px-3 text-sm text-gray-700 dark:border-gray-600 dark:text-gray-200"><input type="checkbox" checked={params.get("overdue") === "1"} onChange={(event) => change("overdue", event.target.checked ? "1" : null)} />Overdue</label>;
				return <FieldFilter key={key} context="tasks" fieldKey={key} value={valueFor(key)} onChange={(value) => change(key, value)} options={optionsFor(key)} milestones={milestones} tasks={tasks} />;
			})}
		</div>
	</section>;
}
