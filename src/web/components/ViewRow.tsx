import type React from "react";
import type { TaskFilterState } from "../hooks/useTaskFilters.ts";
import { FilterPills, LINK_CLASS, TopBarFilters } from "./TaskFilterControls.tsx";

/** A bordered button sized to sit beside the small segmented controls of a view row. */
export const VIEW_ROW_BUTTON_CLASS =
	"inline-flex h-[30px] items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-gray-300 bg-white px-3 text-xs font-medium text-gray-700 transition-colors duration-200 hover:bg-gray-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700";

/**
 * The first row of a view. The left side says how many tasks are shown, with Reset filters while a filter is in use.
 * The right side holds the view controls in a fixed order and never wraps or shrinks: its last control sits flush
 * right, and controls that come and go belong at its start, so nothing after them moves. With `filters`, the view's
 * filter controls go in the top bar and the field filters in use show as pills below the row.
 */
export default function ViewRow({
	label,
	shown,
	total,
	filters,
	children,
}: {
	label: string;
	shown?: number;
	total?: number;
	filters?: TaskFilterState;
	children?: React.ReactNode;
}) {
	const inUse = Boolean(filters?.filters.length);
	return (
		<>
			{filters ? <TopBarFilters state={filters} /> : null}
			{total !== undefined || inUse || children ? (
				<div role="toolbar" aria-label={label} className="flex items-center gap-3">
					<div className="flex min-w-0 flex-1 flex-wrap items-center gap-3">
						{total !== undefined ? (
							<span className="whitespace-nowrap text-sm tabular-nums text-gray-600 dark:text-gray-300">
								Showing {shown} of {total} tasks
							</span>
						) : null}
						{inUse ? (
							<button type="button" onClick={() => filters?.setFilters([])} className={LINK_CLASS}>
								Reset filters
							</button>
						) : null}
					</div>
					{children ? <div className="flex shrink-0 items-center gap-3">{children}</div> : null}
				</div>
			) : null}
			{filters ? <FilterPills state={filters} /> : null}
		</>
	);
}
