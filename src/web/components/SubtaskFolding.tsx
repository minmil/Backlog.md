import { useCallback, useMemo, useState } from "react";
import { type HierarchyRow, visibleHierarchyRows } from "../lib/task-hierarchy.ts";
import { VIEW_ROW_BUTTON_CLASS } from "./ViewRow.tsx";

/**
 * Folding for the board and All Tasks. A parent the user folds or unfolds keeps that state while the view
 * stays open; the others open as `openByDefault` says. Nothing is saved, so a reload starts over.
 */
export function useSubtaskFolding(rows: readonly HierarchyRow[], openByDefault: (row: HierarchyRow) => boolean) {
	const [chosen, setChosen] = useState<Record<string, boolean>>({});
	const isExpanded = useCallback((row: HierarchyRow) => chosen[row.task.id] ?? openByDefault(row), [chosen, openByDefault]);
	const visibleRows = useMemo(() => visibleHierarchyRows(rows, isExpanded), [rows, isExpanded]);
	const parents = rows.filter((row) => row.childIds.length > 0);
	const anyFolded = parents.some((row) => !isExpanded(row));
	return {
		isExpanded,
		visibleRows,
		canFold: parents.length > 0,
		anyFolded,
		toggle: (row: HierarchyRow) => setChosen((current) => ({ ...current, [row.task.id]: !isExpanded(row) })),
		/** Unfold every parent while any is folded, otherwise fold them all. */
		toggleAll: () => setChosen(Object.fromEntries(parents.map((row) => [row.task.id, anyFolded]))),
	};
}

export type SubtaskFolding = ReturnType<typeof useSubtaskFolding>;

export function FoldAllButton({ folding }: { folding: SubtaskFolding }) {
	if (!folding.canFold) return null;
	return (
		<button type="button" onClick={folding.toggleAll} className={`${VIEW_ROW_BUTTON_CLASS} min-w-[88px]`}>
			{folding.anyFolded ? "Unfold all" : "Fold all"}
		</button>
	);
}

/** The control that folds one parent. `count` is how many subtasks it hides; `showCount` also prints it. */
export function FoldToggle({
	taskId,
	count,
	expanded,
	onToggle,
	className,
	showCount = false,
}: {
	taskId: string;
	count: number;
	expanded: boolean;
	onToggle: () => void;
	className: string;
	showCount?: boolean;
}) {
	const subtasks = `${count} ${count === 1 ? "subtask" : "subtasks"}`;
	return (
		<button
			type="button"
			onClick={(event) => {
				event.stopPropagation();
				onToggle();
			}}
			aria-expanded={expanded}
			aria-label={`${expanded ? "Hide" : "Show"} ${subtasks} of ${taskId}`}
			className={`flex shrink-0 items-center rounded text-gray-500 hover:bg-gray-100 hover:text-gray-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-stone-500 dark:text-gray-400 dark:hover:bg-gray-700 dark:hover:text-gray-100 ${className}`}
		>
			{/* An odd size puts the open chevron's point on a pixel centre, right above the board's 1px subtask line */}
			<svg
				className={`h-[13px] w-[13px] shrink-0 transition-transform duration-150 ${expanded ? "rotate-90" : ""}`}
				viewBox="0 0 12 12"
				fill="none"
				stroke="currentColor"
				strokeWidth="1.75"
				aria-hidden="true"
			>
				<path d="M4.5 2.5 8 6l-3.5 3.5" />
			</svg>
			{showCount && subtasks}
		</button>
	);
}
