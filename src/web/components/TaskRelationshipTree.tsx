import { useState } from "react";
import type { Task } from "../../types/index.ts";
import type { DependencyGraph } from "../../utils/dependency-graph.ts";
import SegmentedControl from "./SegmentedControl.tsx";
import { sectionHeadingClass } from "./section-heading.ts";
import EnumBadge, { BLOCKED_TEXT_CLASS } from "./schema/EnumBadge.tsx";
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
	readinessLabel?: string;
}

type Relationship = "parent" | "prerequisite" | "current" | "dependent" | "subtask";

const asRelated = (task: Task): RelatedTask => ({ id: task.id, title: task.title, status: task.status, task });
const displayId = (id: string) => id.replace(/^TASK-/i, "T-");

/** The map shows at most this many nodes per lane, then a "+N more" that opens the list. */
const LANE_LIMIT = 6;
/** Nodes have a fixed height so the connectors can be drawn without measuring the DOM. */
const NODE_HEIGHT = 60;
const NODE_GAP = 8;
const CONNECTOR_WIDTH = 40;
/** The hierarchy line runs down the left edge: parent → this task → subtasks, which are indented by TREE_INDENT. */
const TREE_X = 16;
const TREE_INDENT = 40;
const TREE_LABEL_HEIGHT = 28;

const roleLabel: Partial<Record<Relationship, string>> = { parent: "Parent", current: "This task", subtask: "Subtask" };
const listLabel: Record<Relationship, string> = { parent: "Parent", prerequisite: "Depends on", current: "This task", dependent: "Blocks", subtask: "Subtask" };
/** Colour is kept to the current task (blue) and the subtask tree (violet); everything else stays neutral. */
const roleTone: Partial<Record<Relationship, string>> = { current: "text-blue-700 dark:text-blue-200", subtask: "text-violet-700 dark:text-violet-300" };
const SUBTASK_LINE = "text-violet-400 dark:text-violet-400/80";

const centerOf = (index: number) => NODE_HEIGHT / 2 + index * (NODE_HEIGHT + NODE_GAP);
const arrowHead = (x: number, y: number) => `M${x - 5} ${y - 5}L${x} ${y}L${x - 5} ${y + 5}`;

/**
 * Draws the arrows between a side lane and the current task. Incoming lanes converge on a rail
 * that points into the current task; outgoing lanes leave the current task and fan out to each node.
 */
function Connector({ count, direction, relationship }: { count: number; direction: "in" | "out"; relationship: "prerequisite" | "dependent" }) {
	const shown = Math.max(1, Math.min(count, LANE_LIMIT));
	const height = centerOf(shown - 1) + NODE_HEIGHT / 2;
	const mid = NODE_HEIGHT / 2;
	const rail = CONNECTOR_WIDTH / 2;
	const end = CONNECTOR_WIDTH - 2;
	const paths: string[] = [];
	if (count <= 1) paths.push(`M2 ${mid}H${end}`, arrowHead(end, mid));
	else if (direction === "in") {
		for (let index = 0; index < shown; index++) paths.push(`M0 ${centerOf(index)}H${rail}`);
		paths.push(`M${rail} ${mid}V${centerOf(shown - 1)}`, `M${rail} ${mid}H${end}`, arrowHead(end, mid));
	} else {
		paths.push(`M2 ${mid}H${rail}`, `M${rail} ${mid}V${centerOf(shown - 1)}`);
		for (let index = 0; index < shown; index++) paths.push(`M${rail} ${centerOf(index)}H${end}`, arrowHead(end, centerOf(index)));
	}
	const tone = count === 0 ? "text-gray-300 dark:text-gray-600" : direction === "out" ? "text-blue-500 dark:text-blue-400" : "text-gray-400 dark:text-gray-500";
	return <svg aria-hidden="true" data-task-map-connector={relationship} className={tone} width={CONNECTOR_WIDTH} height={height} viewBox={`0 0 ${CONNECTOR_WIDTH} ${height}`} fill="none">
		{paths.map((d) => <path key={d} d={d} stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />)}
	</svg>;
}

/** Folder-tree branches from the left edge of the current task into each subtask. */
function SubtaskBranches({ count }: { count: number }) {
	const shown = Math.min(count, LANE_LIMIT);
	const centers = Array.from({ length: shown }, (_, index) => TREE_LABEL_HEIGHT + centerOf(index));
	const last = centers.at(-1) ?? 0;
	const radius = 6;
	const paths = [
		`M${TREE_X} 0V${last - radius}Q${TREE_X} ${last} ${TREE_X + radius} ${last}H${TREE_INDENT}`,
		...centers.slice(0, -1).map((y) => `M${TREE_X} ${y}H${TREE_INDENT}`),
	];
	return <svg aria-hidden="true" data-task-map-connector="subtask" className={`block ${SUBTASK_LINE}`} width={TREE_INDENT} height={last + 1} viewBox={`0 0 ${TREE_INDENT} ${last + 1}`} fill="none">
		{paths.map((d) => <path key={d} d={d} stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />)}
	</svg>;
}

export default function TaskRelationshipTree({ task, parent, subtasks, graph, tasks, onNavigate, readinessLabel }: Props) {
	const [view, setView] = useState<"map" | "list">("map");
	const { schema } = useSchema();
	// Status reads the same here as in the header: the shared pill with its dot colour.
	const status = (value: string) => <EnumBadge fieldKey="status" value={value} options={schema.fields.status?.values} dot className="shrink-0" />;
	const fromGraph = (depth: "dependencyDepth" | "dependentDepth") => (graph?.nodes ?? []).filter((node) => node[depth] === 1).map((node) => ({
		id: node.id, title: node.title ?? "", status: node.state === "resolved" ? node.status ?? "Unknown" : node.state === "ambiguous" ? "Ambiguous" : "Unknown",
		task: node.state === "resolved" ? tasks.find((candidate) => candidate.id === node.id) : undefined,
	}));
	const dependencies: RelatedTask[] = graph
		? fromGraph("dependencyDepth")
		: (task.dependencies ?? []).map((id) => {
			const found = tasks.find((candidate) => candidate.id === id);
			return found ? asRelated(found) : { id, title: "", status: "Unknown" };
		});
	const dependents: RelatedTask[] = graph ? fromGraph("dependentDepth") : [];
	const children = subtasks.map(asRelated);

	const title = (related: RelatedTask) => related.task ? <TaskDisplayTitle task={related.task} /> : related.title || "Unknown task";

	const node = (related: RelatedTask, relationship: Relationship) => {
		const id = displayId(related.id);
		const current = relationship === "current";
		const navigable = !current && Boolean(related.task && onNavigate);
		const role = roleLabel[relationship];
		return <button
			key={`${relationship}-${related.id}`}
			type="button"
			data-task-map-role={relationship}
			disabled={!navigable}
			aria-current={current ? "page" : undefined}
			aria-label={`${current ? "Current" : navigable ? "Open" : "Unavailable"} task ${id}: ${related.title || "Unknown task"} (${related.status})`}
			onClick={() => related.task && onNavigate?.(related.task)}
			style={{ height: NODE_HEIGHT }}
			className={`flex w-full min-w-0 flex-col justify-center gap-0.5 rounded-[10px] px-3 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 disabled:cursor-default ${current
				? "border-[1.5px] border-blue-500 bg-blue-50 dark:border-blue-400 dark:bg-blue-500/10"
				: `border border-gray-300 dark:border-gray-600 ${relationship === "subtask" ? "enabled:hover:border-violet-400" : "enabled:hover:border-blue-400"}`}`}
		>
			<span className="flex min-w-0 items-center justify-between gap-2">
				<span className={`truncate text-[11px] leading-4 ${current ? "text-blue-700 dark:text-blue-200" : "text-gray-500 dark:text-gray-400"}`}>
					<span data-task-map-segment="id" className={`font-mono ${current ? "" : "text-gray-700 dark:text-gray-300"}`}>{id}</span>
					{role ? <> · <span className={roleTone[relationship]}>{role}</span></> : null}
				</span>
				{status(related.status)}
			</span>
			<span data-task-map-segment="title" className="truncate text-[13px] leading-5 text-gray-900 dark:text-gray-100">{title(related)}</span>
		</button>;
	};

	const laneLabel = (text: string, count: number, tone = "text-gray-500 dark:text-gray-400") => <span className={`text-[11px] font-medium uppercase tracking-[0.06em] ${tone}`}>{text} · {count}</span>;

	const stack = (items: RelatedTask[], relationship: Exclude<Relationship, "current" | "parent">) => <div className="flex flex-col" style={{ gap: NODE_GAP }}>
		{items.length
			? items.slice(0, LANE_LIMIT).map((item) => node(item, relationship))
			: <div style={{ height: NODE_HEIGHT }} className="flex items-center justify-center rounded-[10px] border border-dashed border-gray-300 text-xs text-gray-500 dark:border-gray-600 dark:text-gray-400">Nothing</div>}
		{items.length > LANE_LIMIT ? <button type="button" onClick={() => setView("list")} className="h-8 rounded-[10px] border border-dashed border-gray-300 text-xs font-medium text-blue-700 hover:bg-gray-50 dark:border-gray-600 dark:text-blue-300 dark:hover:bg-white/5">+{items.length - LANE_LIMIT} more</button> : null}
	</div>;

	// Upstream tasks sit above this task in the list and downstream ones below it, as in the map.
	const rows: Array<{ relationship: Relationship; value: RelatedTask }> = [
		...(parent ? [{ relationship: "parent" as const, value: asRelated(parent) }] : []),
		...dependencies.map((value) => ({ relationship: "prerequisite" as const, value })),
		{ relationship: "current" as const, value: asRelated(task) },
		...dependents.map((value) => ({ relationship: "dependent" as const, value })),
		...children.map((value) => ({ relationship: "subtask" as const, value })),
	];

	return <section aria-label="Task relationships" data-relationship-map className="space-y-4">
		<div className="flex items-center justify-between gap-3">
			<div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
				<h3 className={sectionHeadingClass}>Relationships</h3>
				{readinessLabel ? <span className={`text-xs ${readinessLabel === "Ready to start" ? "font-medium text-emerald-700 dark:text-emerald-300" : readinessLabel.startsWith("Blocked") || readinessLabel.startsWith("Unknown") ? BLOCKED_TEXT_CLASS : "font-medium text-gray-500 dark:text-gray-400"}`}>{readinessLabel}</span> : null}
			</div>
			<SegmentedControl aria-label="Relationship view" value={view} onChange={setView} options={[{ value: "map", label: "Map" }, { value: "list", label: "List" }]} />
		</div>
		{view === "list" ? <ul aria-label="Relationship list" className="text-sm">
			{rows.map(({ relationship, value }) => {
				const current = relationship === "current";
				const navigable = !current && Boolean(value.task && onNavigate);
				return <li key={`${relationship}-${value.id}`}>
					<button type="button" data-task-list-role={relationship} aria-current={current ? "page" : undefined} disabled={!navigable} onClick={() => value.task && onNavigate?.(value.task)} className={`grid w-full grid-cols-[6.5rem_5.5rem_minmax(0,1fr)_auto] items-center gap-3 rounded-md px-2.5 py-2 text-left disabled:cursor-default ${current ? "bg-blue-50 dark:bg-blue-500/10" : "enabled:hover:bg-gray-100 dark:enabled:hover:bg-white/5"}`}>
						<span className={roleTone[relationship] ?? "text-gray-500 dark:text-gray-400"}>{listLabel[relationship]}</span>
						<span className={`font-mono text-xs ${current ? "text-blue-700 dark:text-blue-200" : "text-gray-700 dark:text-gray-300"}`}>{displayId(value.id)}</span>
						<span className="truncate text-gray-900 dark:text-gray-100">{title(value)}</span>
						<span className="justify-self-end">{status(value.status)}</span>
					</button>
				</li>;
			})}
			{rows.length === 1 ? <li className="px-2.5 py-2 text-gray-500 dark:text-gray-400">No related tasks</li> : null}
		</ul>
			: <div className="mx-auto grid w-full max-w-5xl grid-cols-1 gap-y-3 lg:grid-cols-[minmax(0,1fr)_2.5rem_minmax(0,1.3fr)_2.5rem_minmax(0,1fr)] lg:items-start lg:gap-y-0">
				{/* Row 1: the parent above the current task, joined to it by the hierarchy line; side lane labels sit level with that line. */}
				{parent ? <div data-task-map-lane="parent" className="-mb-3 min-w-0 lg:col-start-3 lg:row-start-1 lg:mb-0">
					{node(asRelated(parent), "parent")}
					<span aria-hidden="true" data-task-map-connector="parent" className="block h-4 w-[1.5px] bg-gray-300 dark:bg-gray-600" style={{ marginLeft: TREE_X - 0.75 }} />
				</div> : null}
				<div className="hidden lg:col-start-1 lg:row-start-1 lg:block lg:self-end lg:pb-1.5">{laneLabel("Depends on", dependencies.length)}</div>
				<div className="hidden lg:col-start-5 lg:row-start-1 lg:block lg:self-end lg:pb-1.5">{laneLabel("Dependents", dependents.length)}</div>

				{/* Row 2: depends on → this task → dependents. Subtasks hang under this task, so a long dependents lane grows down beside them. */}
				<div data-task-map-lane="current" className="min-w-0 lg:col-start-3 lg:row-start-2">
					{node(asRelated(task), "current")}
					{children.length ? <div data-task-map-lane="subtask" className="flex">
						<SubtaskBranches count={children.length} />
						<div className="min-w-0 flex-1">
							<div className="flex items-end pb-1.5" style={{ height: TREE_LABEL_HEIGHT }}>{laneLabel("Subtasks", children.length, "text-violet-700 dark:text-violet-300")}</div>
							{stack(children, "subtask")}
						</div>
					</div> : null}
				</div>
				<div className="hidden lg:col-start-2 lg:row-start-2 lg:block"><Connector count={dependencies.length} direction="in" relationship="prerequisite" /></div>
				<div data-task-map-lane="prerequisite" className="min-w-0 space-y-1.5 lg:col-start-1 lg:row-start-2 lg:space-y-0">
					<div className="lg:hidden">{laneLabel("Depends on", dependencies.length)}</div>
					{stack(dependencies, "prerequisite")}
				</div>
				<div className="hidden lg:col-start-4 lg:row-start-2 lg:block"><Connector count={dependents.length} direction="out" relationship="dependent" /></div>
				<div data-task-map-lane="dependent" className="min-w-0 space-y-1.5 lg:col-start-5 lg:row-start-2 lg:space-y-0">
					<div className="lg:hidden">{laneLabel("Dependents", dependents.length)}</div>
					{stack(dependents, "dependent")}
				</div>
			</div>}
	</section>;
}
