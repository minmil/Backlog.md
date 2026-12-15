import type { Task } from "../../types";
import { canonicalTaskId } from "../../utils/task-id.ts";
import { isTerminalStatus } from "../../utils/terminal-status.ts";

/** One displayed task with its place in the parent–subtask tree. */
export interface HierarchyRow {
	task: Task;
	/** 0 for a task shown at the top level. */
	depth: number;
	/** The ID of the row this one is nested under, or null at the top level. */
	parentId: string | null;
	/** IDs of the rows nested directly under this one. */
	childIds: string[];
	/** Shown only so a matching subtask keeps its parent; the task itself does not match the filter. */
	context: boolean;
}

export interface HierarchyOptions {
	/** Order of top-level rows and of the rows under each parent. Without it, input order is kept. */
	compare?: (a: Task, b: Task) => number;
	/** Tasks to draw missing ancestors from, marked as context rows. */
	ancestors?: readonly Task[];
}

const idKey = (id: string): string => canonicalTaskId(id);

/**
 * Lay tasks out as a tree: every task follows its parent when the parent is shown, and siblings keep
 * the given order. Parents found only in `ancestors` are added as context rows. A task whose parent
 * is not shown stays at the top level, and a parent loop never hides a task.
 */
export function buildHierarchyRows(tasks: readonly Task[], options: HierarchyOptions = {}): HierarchyRow[] {
	const shown = new Map<string, { task: Task; context: boolean }>();
	for (const task of tasks) shown.set(idKey(task.id), { task, context: false });
	if (options.ancestors) {
		const known = new Map(options.ancestors.map((task) => [idKey(task.id), task]));
		for (const task of tasks) {
			let parentId = task.parentTaskId;
			while (parentId) {
				const key = idKey(parentId);
				// A shown parent already has its own chain above it, which also ends any parent loop.
				if (shown.has(key)) break;
				const parent = known.get(key);
				if (!parent) break;
				shown.set(key, { task: parent, context: true });
				parentId = parent.parentTaskId;
			}
		}
	}

	const entries = [...shown.values()];
	const childrenOf = new Map<string, typeof entries>();
	const roots: typeof entries = [];
	for (const entry of entries) {
		const parentKey = entry.task.parentTaskId ? idKey(entry.task.parentTaskId) : undefined;
		if (parentKey && parentKey !== idKey(entry.task.id) && shown.has(parentKey)) {
			const siblings = childrenOf.get(parentKey) ?? [];
			siblings.push(entry);
			childrenOf.set(parentKey, siblings);
		} else {
			roots.push(entry);
		}
	}
	const sort = (list: typeof entries) =>
		options.compare ? list.sort((a, b) => options.compare?.(a.task, b.task) ?? 0) : list;

	const rows: HierarchyRow[] = [];
	const placed = new Set<string>();
	const visit = (entry: (typeof entries)[number], depth: number, parentId: string | null) => {
		const key = idKey(entry.task.id);
		if (placed.has(key)) return;
		placed.add(key);
		const row: HierarchyRow = { task: entry.task, depth, parentId, childIds: [], context: entry.context };
		rows.push(row);
		for (const child of sort(childrenOf.get(key) ?? [])) {
			if (placed.has(idKey(child.task.id))) continue;
			row.childIds.push(child.task.id);
			visit(child, depth + 1, entry.task.id);
		}
	};
	for (const root of sort(roots)) visit(root, 0, null);
	// Tasks in a parent loop have no root to hang from, so they join the top level in their own order.
	for (const entry of sort(entries.filter((candidate) => !placed.has(idKey(candidate.task.id))))) visit(entry, 0, null);
	return rows;
}

/** One top-level row per task, in the given order: the Flat layout. */
export function flatHierarchyRows(tasks: readonly Task[]): HierarchyRow[] {
	return tasks.map((task) => ({ task, depth: 0, parentId: null, childIds: [], context: false }));
}

/** Drop the rows under every folded parent. */
export function visibleHierarchyRows(
	rows: readonly HierarchyRow[],
	isExpanded: (row: HierarchyRow) => boolean,
): HierarchyRow[] {
	const visible: HierarchyRow[] = [];
	let hiddenBelowDepth: number | null = null;
	for (const row of rows) {
		if (hiddenBelowDepth !== null && row.depth > hiddenBelowDepth) continue;
		hiddenBelowDepth = row.childIds.length > 0 && !isExpanded(row) ? row.depth : null;
		visible.push(row);
	}
	return visible;
}

/** The rows of a task and everything nested under it, as indexes into `rows`. */
export function subtreeRange(rows: readonly HierarchyRow[], taskId: string): { start: number; end: number } | null {
	const key = idKey(taskId);
	const start = rows.findIndex((row) => idKey(row.task.id) === key);
	if (start === -1) return null;
	let end = start + 1;
	while (end < rows.length && (rows[end]?.depth ?? 0) > (rows[start]?.depth ?? 0)) end += 1;
	return { start, end };
}

/** How many direct subtasks each parent has, and how many of them are in the final status. */
export function countSubtaskProgress(
	tasks: readonly Task[],
	statuses: readonly string[],
): Map<string, { completed: number; total: number }> {
	const progress = new Map<string, { completed: number; total: number }>();
	for (const task of tasks) {
		if (!task.parentTaskId) continue;
		const current = progress.get(task.parentTaskId) ?? { completed: 0, total: 0 };
		current.total += 1;
		if (isTerminalStatus(task.status, [...statuses])) current.completed += 1;
		progress.set(task.parentTaskId, current);
	}
	return progress;
}

/** Where a moved card lands among its siblings: before one of them, or after the last. */
export type SiblingSlot = { before: string } | { after: string } | null;

/**
 * Resolve an insertion point in a column's displayed rows to a slot among the moved task's siblings.
 * `insertAt` counts displayed rows before the drop point, the moved task and its nested rows included.
 * `parentId` is the row the moved task will sit under in this column, or null for the top level.
 */
export function resolveSiblingSlot(
	rows: readonly HierarchyRow[],
	movedId: string,
	parentId: string | null,
	insertAt: number,
): SiblingSlot {
	const moved = subtreeRange(rows, movedId);
	const parentKey = parentId === null ? null : idKey(parentId);
	let before: string | null = null;
	let after: string | null = null;
	rows.forEach((row, index) => {
		if (moved && index >= moved.start && index < moved.end) return;
		if ((row.parentId === null ? null : idKey(row.parentId)) !== parentKey) return;
		if (index < insertAt) after = row.task.id;
		else before ??= row.task.id;
	});
	if (before !== null) return { before };
	if (after !== null) return { after };
	return null;
}

/** The slot one sibling up or down from where the task sits now, or null at either end. */
export function adjacentSiblingSlot(
	rows: readonly HierarchyRow[],
	movedId: string,
	direction: "up" | "down",
): SiblingSlot {
	const key = idKey(movedId);
	const row = rows.find((candidate) => idKey(candidate.task.id) === key);
	if (!row) return null;
	const siblings = rows
		.filter((candidate) => candidate.parentId === row.parentId)
		.map((candidate) => candidate.task.id);
	const index = siblings.findIndex((id) => idKey(id) === key);
	if (direction === "up") {
		const previous = siblings[index - 1];
		return previous ? { before: previous } : null;
	}
	const next = siblings[index + 1];
	if (!next) return null;
	const afterNext = siblings[index + 2];
	return afterNext ? { before: afterNext } : { after: next };
}

/**
 * The column's saved order with the moved task placed at a sibling slot. Only the moved task changes
 * position, so the server keeps every other card's saved order.
 */
export function placeInColumnOrder(columnIds: readonly string[], movedId: string, slot: SiblingSlot): string[] {
	const key = idKey(movedId);
	const ordered = columnIds.filter((id) => idKey(id) !== key);
	if (slot === null) return [...ordered, movedId];
	const anchorKey = idKey("before" in slot ? slot.before : slot.after);
	const anchor = ordered.findIndex((id) => idKey(id) === anchorKey);
	if (anchor === -1) return [...ordered, movedId];
	ordered.splice("before" in slot ? anchor : anchor + 1, 0, movedId);
	return ordered;
}
