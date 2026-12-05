import type { Task } from "../../types/index.ts";
import type { DependencyGraph } from "../../utils/dependency-graph.ts";
import { useSchema } from "./schema/SchemaProvider.tsx";
import TaskDisplayTitle from "./schema/TaskDisplayTitle.tsx";

interface RelatedTask {
	id: string;
	title: string;
	status: string;
	task?: Task;
}

interface Props {
	task: Task;
	parent: Task | null;
	subtasks: Task[];
	graph?: DependencyGraph | null;
	tasks: Task[];
	onNavigate?: (task: Task) => void;
}

const asRelated = (task: Task): RelatedTask => ({ id: task.id, title: task.title, status: task.status, task });
const displayId = (id: string) => id.replace(/^TASK-/i, "T-");

type Relationship = "parent" | "prerequisite" | "current" | "dependent" | "subtask";

const cardColors: Record<Relationship, string> = {
	parent: "border-slate-300 bg-slate-50 hover:border-slate-500 dark:border-slate-600 dark:bg-slate-800",
	prerequisite: "border-amber-300 bg-amber-50 hover:border-amber-500 dark:border-amber-700 dark:bg-amber-950/30",
	current: "border-blue-500 bg-blue-50 hover:border-blue-600 dark:border-blue-400 dark:bg-blue-950/40",
	dependent: "border-teal-300 bg-teal-50 hover:border-teal-500 dark:border-teal-700 dark:bg-teal-950/30",
	subtask: "border-violet-300 bg-violet-50 hover:border-violet-500 dark:border-violet-700 dark:bg-violet-950/30",
};

type Connector = Exclude<Relationship, "current">;

const arrowColors: Record<Connector, string> = {
	parent: "text-slate-400 dark:text-slate-500",
	prerequisite: "text-amber-500 dark:text-amber-400",
	dependent: "text-teal-500 dark:text-teal-400",
	subtask: "text-violet-500 dark:text-violet-400",
};

function Arrow({ direction, relationship }: { direction: "right" | "down"; relationship: Connector }) {
	return <svg
		aria-hidden="true"
		data-task-map-connector={relationship}
		className={`pointer-events-none absolute hidden h-4 w-4 lg:block ${direction === "right" ? "left-full top-1/2 -translate-y-1/2" : "left-1/2 top-full -translate-x-1/2"} ${arrowColors[relationship]}`}
		viewBox="0 0 16 16"
		fill="none"
	>
		<path d={direction === "right" ? "M1 8h13m-5-5 5 5-5 5" : "M8 1v13m-5-5 5 5 5-5"} stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
	</svg>;
}

export default function TaskRelationshipTree({ task, parent, subtasks, graph, tasks, onNavigate }: Props) {
	const { schema, registry } = useSchema();
	const cardIdField = schema.ui.board.card_id_field;
	const dependencies = graph
		? graph.nodes.filter((node) => node.dependencyDepth === 1).map((node) => ({
			id: node.id, title: node.title ?? "", status: node.state === "resolved" ? node.status ?? "Unknown" : node.state === "ambiguous" ? "Ambiguous" : "Unknown",
			task: node.state === "resolved" ? tasks.find((candidate) => candidate.id === node.id) : undefined,
		}))
		: (task.dependencies ?? []).map((id) => {
			const found = tasks.find((candidate) => candidate.id === id);
			return found ? asRelated(found) : { id, title: "", status: "Unknown" };
		});
	const dependents = graph?.nodes.filter((node) => node.dependentDepth === 1).map((node) => ({
		id: node.id, title: node.title ?? "", status: node.state === "resolved" ? node.status ?? "Unknown" : node.state === "ambiguous" ? "Ambiguous" : "Unknown",
		task: node.state === "resolved" ? tasks.find((candidate) => candidate.id === node.id) : undefined,
	})) ?? [];
	const card = (related: RelatedTask, relationship: Relationship) => {
		const id = displayId(related.id);
		const value = related.task && cardIdField ? registry.getField(related.task, cardIdField) : undefined;
		const reference = typeof value === "string" && value !== id && value !== related.id ? value : "";
		const navigable = Boolean(related.task && onNavigate);
		return <button
			key={`${relationship}-${related.id}`}
			type="button"
			data-task-map-role={relationship}
			disabled={!navigable}
			aria-current={relationship === "current" ? "page" : undefined}
			aria-label={`${navigable ? "Open" : "Unavailable"} task ${id}${reference ? `, ${reference}` : ""}: ${related.title || "Unknown task"} (${related.status})`}
			onClick={() => related.task && onNavigate?.(related.task)}
			className={`min-h-20 w-full min-w-0 rounded-lg border-2 p-3 text-left text-sm transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 disabled:cursor-default ${cardColors[relationship]}`}
		>
			<span className="flex flex-wrap items-baseline gap-y-1 break-words leading-snug text-gray-900 dark:text-gray-100">
				<span data-task-map-segment="id" className="mr-2 border-r border-gray-300 pr-2 font-semibold dark:border-gray-600">{id}</span>
				{reference ? <span data-task-map-segment="reference" className="mr-2 border-r border-gray-300 pr-2 dark:border-gray-600">{reference}</span> : null}
				<span data-task-map-segment="title" className="min-w-[7rem] flex-1 font-medium">{related.task ? <TaskDisplayTitle task={related.task} /> : related.title || "Unknown task"}</span>
			</span>
			<span className="mt-2 inline-block rounded-md bg-white/80 px-1.5 py-0.5 text-xs font-medium text-gray-700 dark:bg-gray-800 dark:text-gray-200">{related.status}</span>
		</button>;
	};

	const lane = (relationship: Connector, label: string, items: RelatedTask[], position: string) => items.length ? <div data-task-map-lane={relationship} className={`min-w-0 self-center ${relationship === "parent" ? "lg:w-[135%] lg:justify-self-center" : ""} ${position}`}>
		<h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-600 dark:text-gray-300">{label}</h4>
		<div className={`relative space-y-2 ${relationship === "subtask" ? "border-l-2 border-violet-300 pl-5 dark:border-violet-700" : ""}`}>
			{items.map((item) => relationship === "subtask" ? <div key={item.id} className="relative before:absolute before:-left-5 before:top-1/2 before:w-5 before:border-t-2 before:border-violet-300 dark:before:border-violet-700">{card(item, relationship)}</div> : card(item, relationship))}
			{relationship === "parent" || relationship === "prerequisite" ? <Arrow direction={relationship === "parent" ? "down" : "right"} relationship={relationship} /> : null}
		</div>
	</div> : null;

	return <section aria-label="Task map" data-relationship-map className="rounded-lg border border-gray-200 bg-gray-50/70 p-4 dark:border-gray-700 dark:bg-gray-800/60">
		<h3 className="mb-4 text-lg font-semibold text-gray-900 dark:text-gray-100">Task map</h3>
		<div className="grid grid-cols-1 items-center gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)_minmax(0,1fr)]">
			{parent ? lane("parent", "Parent", [asRelated(parent)], "lg:col-start-2 lg:row-start-1") : null}
			{lane("prerequisite", "Depends on", dependencies, "lg:col-start-1 lg:row-start-2")}
			<div data-task-map-lane="current" className="min-w-0 self-center lg:col-start-2 lg:row-start-2">
				<h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-blue-700 dark:text-blue-300">Current task</h4>
				<div className="relative">
					{card(asRelated(task), "current")}
					{dependents.length ? <Arrow direction="right" relationship="dependent" /> : null}
					{subtasks.length ? <Arrow direction="down" relationship="subtask" /> : null}
				</div>
			</div>
			{lane("dependent", "Dependents", dependents, "lg:col-start-3 lg:row-start-2")}
			{lane("subtask", "Subtasks", subtasks.map(asRelated), "lg:col-start-2 lg:row-start-3")}
		</div>
	</section>;
}
