import type { Task } from "../../types/index.ts";
import type { DependencyGraph } from "../../utils/dependency-graph.ts";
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

export default function TaskRelationshipTree({ task, parent, subtasks, graph, tasks, onNavigate }: Props) {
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
	if (!parent && !subtasks.length && !dependencies.length && !dependents.length) return null;

	const node = (related: RelatedTask, edge?: string) => <li key={`${edge ?? "current"}-${related.id}`} className="flex min-w-0 items-start gap-2 py-1">
		{edge ? <span className="w-28 shrink-0 pt-1 text-xs text-gray-500 dark:text-gray-400">{edge}</span> : null}
		<button type="button" disabled={!related.task || !onNavigate} onClick={() => related.task && onNavigate?.(related.task)} className="min-w-0 rounded-md border border-gray-200 bg-white px-2.5 py-1.5 text-left text-sm hover:border-blue-300 hover:bg-blue-50 disabled:cursor-default disabled:hover:border-gray-200 disabled:hover:bg-white dark:border-gray-600 dark:bg-gray-800 dark:hover:bg-gray-700 dark:disabled:hover:bg-gray-800">
			<span className="font-mono text-xs text-gray-500 dark:text-gray-400">{related.id}</span>{" "}
			<span className="font-medium text-gray-900 dark:text-gray-100">{related.task ? <TaskDisplayTitle task={related.task} /> : related.title}</span>{" "}
			<span className="ml-1 whitespace-nowrap rounded-circle bg-gray-100 px-1.5 py-0.5 text-[11px] text-gray-600 dark:bg-gray-700 dark:text-gray-300">{related.status}</span>
		</button>
	</li>;

	return <section aria-label="Task map" data-relationship-map className="rounded-lg border border-gray-200 bg-gray-50/70 p-4 dark:border-gray-700 dark:bg-gray-800/60">
		<h3 className="mb-3 text-lg font-semibold text-gray-900 dark:text-gray-100">Task map</h3>
		<ul className="space-y-1">
			{parent ? node(asRelated(parent), "↑ parent") : null}
			<li className="rounded-md border-l-2 border-blue-500 bg-blue-50 px-3 py-2 dark:bg-blue-900/20">
				<span className="font-mono text-xs text-blue-700 dark:text-blue-300">{task.id}</span>{" "}
				<span className="font-semibold text-gray-900 dark:text-gray-100"><TaskDisplayTitle task={task} /></span>{" "}
				<span className="ml-1 whitespace-nowrap rounded-circle bg-white px-1.5 py-0.5 text-[11px] text-gray-600 dark:bg-gray-700 dark:text-gray-300">{task.status}</span>
			</li>
			{dependencies.map((item) => node(item, "← depends on"))}
			{dependents.map((item) => node(item, "→ blocks"))}
			{subtasks.map((item) => node(asRelated(item), "↓ subtask"))}
		</ul>
	</section>;
}
