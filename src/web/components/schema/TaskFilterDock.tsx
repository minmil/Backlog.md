import type { FieldValue } from "../../../schema/field-registry.ts";
import type { Milestone, Task } from "../../../types/index.ts";
import { type FilterView, NO_VALUE, OVERDUE, type TaskFilter } from "../../../utils/task-filters.ts";
import { useTaskFilters } from "../../hooks/useTaskFilters.ts";
import LabelFilterDropdown from "../LabelFilterDropdown.tsx";
import FieldFilter from "./FieldFilter.tsx";
import MilestonePicker from "./MilestonePicker.tsx";
import { useSchema } from "./SchemaProvider.tsx";

interface Props {
	view: FilterView;
	tasks: Task[];
	milestones?: Milestone[];
	availableLabels?: string[];
}

/** FieldFilter's value for "no assignee". */
const UNASSIGNED = "__unassigned__";

export default function TaskFilterDock({ view, tasks, milestones = [], availableLabels = [] }: Props) {
	const { schema } = useSchema();
	const { keys, filters, setFilters, choices } = useTaskFilters(view, tasks, availableLabels);
	const valuesOf = (key: string) => filters.find((filter) => filter.key === key && !filter.not)?.values ?? [];
	const setValues = (key: string, values: string[]) =>
		setFilters([...filters.filter((filter) => !(filter.key === key && !filter.not)), ...(values.length ? [{ key, not: false, values } satisfies TaskFilter] : [])]);
	const valueFor = (key: string): FieldValue | null => {
		const field = schema.fields[key];
		const values = valuesOf(key).map((value) => (value === NO_VALUE && key === "assignee" ? UNASSIGNED : value));
		if (!values.length) return null;
		if ((field?.type === "string-list" || field?.type === "multi-enum" || field?.type === "user-list") && key !== "assignee") return values;
		if (field?.type === "bool") return values[0] === "true";
		if (field?.type === "number") return Number(values[0]);
		return values[0] ?? null;
	};
	const change = (key: string, value: FieldValue | null) =>
		setValues(key, (Array.isArray(value) ? value : value === null || value === "" ? [] : [String(value)]).map((item) => (item === UNASSIGNED ? NO_VALUE : item)));
	const reset = () => setFilters([]);
	if (!keys.length) return null;
	return <section aria-label="Task filters" className="rounded-xl border border-gray-200 bg-white p-3 shadow-sm dark:border-gray-700 dark:bg-gray-800">
		<div className="mb-3 flex items-center justify-between gap-3">
			<div className="flex items-center gap-2 text-sm font-semibold text-gray-800 dark:text-gray-100">Filters {filters.length > 0 && <span className="rounded-full bg-blue-100 px-2 py-0.5 text-xs text-blue-700 dark:bg-blue-900/50 dark:text-blue-200">{filters.length} active</span>}</div>
			<button type="button" onClick={reset} disabled={filters.length === 0} className="rounded-lg border border-blue-300 bg-blue-50 px-3 py-1.5 text-sm font-semibold text-blue-700 hover:bg-blue-100 disabled:border-gray-200 disabled:bg-gray-50 disabled:text-gray-400 dark:border-blue-700 dark:bg-blue-950/50 dark:text-blue-200 dark:hover:bg-blue-900/60 dark:disabled:border-gray-700 dark:disabled:bg-gray-800 dark:disabled:text-gray-500">Reset filters</button>
		</div>
		<div className="flex flex-wrap items-center gap-2.5">
			{keys.map((key) => {
				if (key === "status" || key === "labels") return <LabelFilterDropdown key={key} availableLabels={choices(key)} selectedLabels={valuesOf(key)} onChange={(items) => setValues(key, items)} menuId={`task-filter-${key}`} label={key === "status" ? schema.fields.status?.label ?? "Status" : undefined} emptyLabel={key === "status" ? "All" : undefined} className={key === "status" ? "min-w-[180px]" : undefined} />;
				if (key === "milestone") return <MilestonePicker key={key} fieldLabel={schema.fields.milestone?.label ?? "Milestone"} label={schema.fields.milestone?.label ?? "Milestone"} value={String(valueFor(key) ?? "")} onChange={(next) => change(key, next || null)} milestones={milestones} tasks={tasks} choices={[{ value: "", label: "All milestones" }, { value: NO_VALUE, label: "No milestone" }]} />;
				if (key === OVERDUE) return <label key={key} className="inline-flex h-10 items-center gap-2 rounded-lg border border-gray-300 px-3 text-sm text-gray-700 dark:border-gray-600 dark:text-gray-200"><input type="checkbox" checked={filters.some((filter) => filter.key === OVERDUE)} onChange={(event) => setFilters([...filters.filter((filter) => filter.key !== OVERDUE), ...(event.target.checked ? [{ key: OVERDUE, not: false, values: [] }] : [])])} />Overdue</label>;
				return <FieldFilter key={key} context="tasks" fieldKey={key} value={valueFor(key)} onChange={(value) => change(key, value)} options={choices(key)} milestones={milestones} tasks={tasks} />;
			})}
		</div>
	</section>;
}
