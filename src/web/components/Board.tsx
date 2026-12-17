import React, { useEffect, useMemo, useRef, useState } from 'react';
import { type Milestone, type Task } from '../../types';
import { apiClient, type ReorderTaskPayload } from '../lib/api';
import { buildLanes, DEFAULT_LANE_KEY, groupTasksByLaneAndStatus, type LaneMode, sortTasksForStatus } from '../lib/lanes';
import { collectArchivedMilestoneKeys, milestoneCanonicalizer, milestoneKey } from '../utils/milestones';
import { getTerminalStatus } from '../../utils/terminal-status';
import { getProjectValues } from '../../utils/project-config';
import { getTaskTypeValues } from '../../utils/task-type-config';
import { NO_VALUE, type TaskFilter, taskMatchesFilters } from '../../utils/task-filters';
import { resolveTaskById } from '../../utils/task-id';
import TaskColumn from './TaskColumn';
import { BoardLoadingSkeleton } from './BoardLoadingSkeleton';
import CleanupModal from './CleanupModal';
import SelectControl from './SelectControl.tsx';
import SegmentedControl from './SegmentedControl.tsx';
import { useSchema } from './schema/SchemaProvider.tsx';
import { milestoneTerminology } from '../utils/milestone-terminology.ts';
import { SuccessToast } from './SuccessToast';
import SubtaskLayoutControl from './SubtaskLayoutControl.tsx';
import ViewRow from './ViewRow.tsx';
import type { TaskFilterState } from '../hooks/useTaskFilters.ts';
import { useSubtaskLayout } from '../hooks/useSubtaskLayout.ts';
import { buildHierarchyRows, countSubtaskProgress, type HierarchyRow } from '../lib/task-hierarchy.ts';
import { FoldAllButton, useSubtaskFolding } from './SubtaskFolding.tsx';
import { EarlierReleasesControl, PAST_RELEASE_SURFACE, PAST_RELEASES_STEP, PastLabel, ReleaseProgress, splitReleases, TodayLine } from './ReleaseTimeline.tsx';

interface BoardProps {
  onEditTask: (task: Task) => void;
  highlightTaskId?: string | null;
  tasks: Task[];
  onRefreshData?: () => Promise<void>;
  onTasksUpdated?: (tasks: Task[], requestTask: Task) => void;
  statuses: string[];
  isLoading: boolean;
  loadingMessage?: string | null;
  loadError?: Error | null;
  milestones: string[];
  availableLabels: string[];
  milestoneEntities: Milestone[];
  archivedMilestones: Milestone[];
  laneMode: LaneMode;
  onLaneChange: (mode: LaneMode) => void;
  /** The board's task filters; without them every task shows. */
  taskFilters?: TaskFilterState;
  availablePriorities?: string[];
  availableTypes?: string[];
  availableProjects?: string[];
  hideEmptyColumns?: boolean;
  dateFormat?: string;
}

const NO_FILTERS: TaskFilter[] = [];
// The board opens with every group unfolded: it is read for the state of every card.
const openEveryParent = () => true;

const BOARD_FILTER_BUTTON_CLASS =
  'h-10 py-2 px-3 text-sm border border-gray-300 dark:border-gray-600 rounded-lg whitespace-nowrap transition-colors duration-200 text-gray-700 dark:text-gray-200 bg-white dark:bg-gray-800 hover:bg-gray-100 dark:hover:bg-gray-700';

const Board: React.FC<BoardProps> = ({
  onEditTask,
  highlightTaskId,
  tasks,
  onRefreshData,
  onTasksUpdated,
  statuses,
  isLoading,
  loadingMessage,
  loadError,
  milestoneEntities,
  archivedMilestones,
  laneMode,
  onLaneChange,
  taskFilters,
  availablePriorities,
  availableTypes,
  availableProjects,
  hideEmptyColumns = false,
  dateFormat,
}) => {
  const subtaskProgressByTaskId = useMemo(() => countSubtaskProgress(tasks, statuses), [tasks, statuses]);
  const [subtaskLayout] = useSubtaskLayout();
  const { schema, registry } = useSchema();
  const milestoneTerms = milestoneTerminology(schema);
  const [updateError, setUpdateError] = useState<string | null>(null);
  const [selectedTaskIds, setSelectedTaskIds] = useState<string[]>([]);
  const [selectionAnchorId, setSelectionAnchorId] = useState<string | null>(null);
  // True while a drag that moves the whole selection is in flight, so every selected card can
  // carry the same dragging treatment as the grabbed one.
  const [isSelectionDragging, setIsSelectionDragging] = useState(false);
  const [batchMoveStatus, setBatchMoveStatus] = useState<string>('');
  const [dragSourceStatus, setDragSourceStatus] = useState<string | null>(null);
  const [dragSourceLane, setDragSourceLane] = useState<string | null>(null);
  // Set one task after dragstart, never inside it: see handleColumnDragStart.
  const [hiddenColumnsRevealed, setHiddenColumnsRevealed] = useState(false);
  const revealHiddenColumnsTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [showCleanupModal, setShowCleanupModal] = useState(false);
  const [cleanupSuccessMessage, setCleanupSuccessMessage] = useState<string | null>(null);
  const [collapsedLanes, setCollapsedLanes] = useState<Record<string, boolean>>({});
  const [shownPastLanes, setShownPastLanes] = useState(0);
  const terminalStatus = getTerminalStatus(statuses);
  const typeOptions = useMemo(() => getTaskTypeValues(availableTypes), [availableTypes]);
  const projectOptions = useMemo(() => getProjectValues(availableProjects), [availableProjects]);
  const archivedMilestoneIds = useMemo(
    () => collectArchivedMilestoneKeys(archivedMilestones, milestoneEntities),
    [archivedMilestones, milestoneEntities]
  );
  const filters = taskFilters?.filters ?? NO_FILTERS;
  const canonicalizeMilestone = useMemo(() => milestoneCanonicalizer(milestoneEntities, archivedMilestones), [milestoneEntities, archivedMilestones]);
  // The milestones an "is" milestone filter keeps; their lanes open and the others start collapsed. "" is no milestone.
  const milestoneFilter = useMemo(() => {
    const values = filters.find((filter) => filter.key === 'milestone' && !filter.not)?.values;
    return values ? new Set(values.map((value) => (value === NO_VALUE ? '' : canonicalizeMilestone(value)))) : null;
  }, [filters, canonicalizeMilestone]);
  const hasActiveFilters = filters.length > 0;
  const filteredTasks = useMemo(
    () => (hasActiveFilters ? tasks.filter((task) => taskMatchesFilters(registry, task, filters, canonicalizeMilestone)) : tasks),
    [tasks, filters, hasActiveFilters, registry, canonicalizeMilestone],
  );

  // Handle highlighting a task (opening its edit popup)
  useEffect(() => {
    if (highlightTaskId && tasks.length > 0) {
      const resolution = resolveTaskById(tasks, highlightTaskId);
      if (resolution.status === 'found') {
        const timer = setTimeout(() => {
          onEditTask(resolution.task);
        }, 100);
        return () => clearTimeout(timer);
      }
    }
  }, [highlightTaskId, tasks, onEditTask]);

  const clearSelection = React.useCallback(() => {
    setSelectedTaskIds([]);
    setSelectionAnchorId(null);
    // A completed batch drop can unmount the grabbed card before its dragend fires, so the
    // selection-drag state resets here rather than trusting that event.
    setIsSelectionDragging(false);
  }, []);

  const toggleTaskSelection = React.useCallback((taskId: string) => {
    setSelectedTaskIds((previous) =>
      previous.includes(taskId) ? previous.filter((id) => id !== taskId) : [...previous, taskId]
    );
    setSelectionAnchorId(taskId);
  }, []);

  // A range only adds to the selection, so leaving the anchor on the first clicked card reaches the
  // same union a moved anchor would. The anchor moves on ctrl-click, where it does change the range.
  const selectTaskRange = React.useCallback((taskIds: string[]) => {
    setSelectedTaskIds((previous) => {
      const next = [...previous];
      for (const taskId of taskIds) {
        if (!next.includes(taskId)) next.push(taskId);
      }
      return next;
    });
  }, []);

  useEffect(() => {
    if (selectedTaskIds.length === 0) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') clearSelection();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [selectedTaskIds.length, clearSelection]);


  // targetMilestone is only supplied by a drop into a milestone lane; the toolbar moves the
  // selection between columns and leaves every task's milestone alone.
  const handleBatchMove = async (targetStatus: string, targetMilestone?: string | null) => {
    if (selectedTaskIds.length === 0 || !targetStatus) return;
    const resolutions = selectedTaskIds.map((taskId) => {
      const resolution = resolveTaskById(tasks, taskId);
      return { taskId, task: resolution.status === 'found' ? resolution.task : undefined };
    });
    const selectedTasks = resolutions
      .map((resolution) => resolution.task)
      .filter((task): task is Task => task !== undefined);

    // The batch lands in the target column in the order it reads on the board, not in the order
    // the cards happened to be clicked. Unresolvable IDs stay in the request so the server can
    // report them per task.
    const orderedTasks = statuses.flatMap((status) =>
      sortTasksForStatus(selectedTasks.filter((task) => task.status === status), status)
    );
    const orderedIds = new Set(orderedTasks.map((task) => task.id));
    const taskIds = [
      ...orderedTasks.map((task) => task.id),
      ...resolutions.filter(({ task }) => !task || !orderedIds.has(task.id)).map(({ taskId }) => taskId),
    ];

    // Dropping the selection back where it already sits changes nothing, so it stays a pure no-op:
    // no request, no refresh, and the selection survives so the drag can be retried.
    const landsWhereItAlreadyIs =
      selectedTasks.length === taskIds.length &&
      selectedTasks.every(
        (task) =>
          task.status === targetStatus &&
          (targetMilestone === undefined ||
            canonicalizeMilestone(task.milestone) === canonicalizeMilestone(targetMilestone))
      );
    if (landsWhereItAlreadyIs) return;

    const requestTask = selectedTasks[0];
    clearSelection();
    setBatchMoveStatus('');
    try {
      const result = await apiClient.moveTasks({
        taskIds,
        targetStatus,
        ...(targetMilestone !== undefined ? { targetMilestone } : {}),
      });
      setUpdateError(
        result.failures.length > 0
          ? `Could not move ${result.failures.length} of ${taskIds.length} tasks. ${result.failures
              .map((failure) => `${failure.taskId}: ${failure.reason}`)
              .join(' ')}`
          : null
      );
      // Feed the moved tasks back through the board's own store update, exactly as a single-card
      // reorder does. Reloading every board resource instead remounts the whole view.
      const movedTasks = result.changedTasks ?? result.tasks;
      if (requestTask && onTasksUpdated && movedTasks.length > 0) {
        onTasksUpdated(movedTasks, requestTask);
      } else if (onRefreshData) await onRefreshData();
    } catch (err) {
      setUpdateError(err instanceof Error ? err.message : 'Failed to move tasks');
    }
  };

  const handleTaskUpdate = async (taskId: string, updates: Partial<Task>) => {
    try {
      await apiClient.updateTask(taskId, updates);
      // Refresh data to reflect the changes
      if (onRefreshData) {
        await onRefreshData();
      }
      setUpdateError(null);
    } catch (err) {
      setUpdateError(err instanceof Error ? err.message : 'Failed to update task');
    }
  };

  const handleTaskReorder = async (payload: ReorderTaskPayload) => {
    try {
      const requestResolution = resolveTaskById(tasks, payload.taskId);
      const requestTask = requestResolution.status === 'found' ? requestResolution.task : undefined;
      const result = await apiClient.reorderTask(payload);
      if (requestTask && onTasksUpdated) {
        onTasksUpdated(result.changedTasks ?? [result.task], requestTask);
      } else if (onRefreshData) await onRefreshData();
      setUpdateError(null);
    } catch (err) {
      setUpdateError(err instanceof Error ? err.message : 'Failed to reorder task');
    }
  };

  const handleCleanupSuccess = async (message: string) => {
    setShowCleanupModal(false);
    setCleanupSuccessMessage(message);

    // Refresh data to reflect the changes
    if (onRefreshData) {
      await onRefreshData();
    }

    // Auto-dismiss after 4 seconds
    setTimeout(() => {
      setCleanupSuccessMessage(null);
    }, 4000);
  };

  // Use all tasks for building lanes (so we can show/collapse other milestones)
  const lanes = useMemo(
    () => buildLanes(laneMode, tasks, milestoneEntities.map((milestone) => milestone.id), milestoneEntities, {
      archivedMilestoneIds,
      archivedMilestones,
    }),
    [laneMode, tasks, milestoneEntities, archivedMilestoneIds, archivedMilestones]
  );

  // Check if any tasks actually have milestones assigned
  const hasTasksWithMilestones = useMemo(() => {
    if (archivedMilestoneIds.length === 0) {
      return tasks.some(task => task.milestone && task.milestone.trim() !== '');
    }
    const archivedKeys = new Set(archivedMilestoneIds.map((value) => milestoneKey(value)));
    return tasks.some(task => {
      const key = milestoneKey(canonicalizeMilestone(task.milestone));
      return key.length > 0 && !archivedKeys.has(key);
    });
  }, [tasks, archivedMilestoneIds, canonicalizeMilestone]);

  // Use all tasks for lane grouping (for counts and visibility)
  const tasksByLane = useMemo(
    () => groupTasksByLaneAndStatus(laneMode, lanes, statuses, tasks, {
      archivedMilestoneIds,
      milestoneEntities,
      archivedMilestones,
    }),
    [laneMode, lanes, statuses, tasks, archivedMilestoneIds, milestoneEntities, archivedMilestones]
  );

  // Separate grouping for filtered display in columns
  const filteredTasksByLane = useMemo(
    () =>
      groupTasksByLaneAndStatus(laneMode, lanes, statuses, filteredTasks, {
        archivedMilestoneIds,
        milestoneEntities,
        archivedMilestones,
      }),
    [laneMode, lanes, statuses, filteredTasks, archivedMilestoneIds, milestoneEntities, archivedMilestones]
  );

  const displayTasksByLane = hasActiveFilters ? filteredTasksByLane : tasksByLane;
  const laneMetadataTasksByLane = hasActiveFilters ? filteredTasksByLane : tasksByLane;

  // Every column's grouped rows, one column after another, so one fold state covers the board.
  const grouped = subtaskLayout === 'grouped';
  const boardRows = useMemo(() => {
    if (!grouped) return [];
    const rows: HierarchyRow[] = [];
    for (const statusMap of displayTasksByLane.values()) {
      for (const columnTasks of statusMap.values()) rows.push(...buildHierarchyRows(columnTasks));
    }
    return rows;
  }, [grouped, displayTasksByLane]);
  const folding = useSubtaskFolding(boardRows, openEveryParent);
  const foldedAwayIds = useMemo(() => {
    const shown = new Set(folding.visibleRows);
    return boardRows.filter((row) => !shown.has(row)).map((row) => row.task.id);
  }, [boardRows, folding.visibleRows]);

  const getTasksForLane = (laneKey: string, status: string): Task[] => {
    const statusMap = displayTasksByLane.get(laneKey);
    if (!statusMap) {
      return [];
    }
    return statusMap.get(status) ?? [];
  };

  const laneTaskCount = (laneKey: string): number => {
    const statusMap = laneMetadataTasksByLane.get(laneKey);
    if (!statusMap) return 0;
    let count = 0;
    for (const list of statusMap.values()) {
      count += list.length;
    }
    return count;
  };

  const countDoneTasksInLane = (laneKey: string): number => {
    const statusMap = laneMetadataTasksByLane.get(laneKey);
    if (!statusMap) return 0;
    let count = 0;
    for (const [status, taskList] of statusMap) {
      if (status.toLowerCase().includes('done') || status.toLowerCase().includes('complete')) {
        count += taskList.length;
      }
    }
    return count;
  };

  const getLaneProgress = (laneKey: string): number => {
    const total = laneTaskCount(laneKey);
    if (total === 0) return 0;
    const done = countDoneTasksInLane(laneKey);
    return Math.round((done / total) * 100);
  };

  // Filter out empty lanes in milestone mode
  const visibleLanes = useMemo(() => {
    if (laneMode !== 'milestone') return lanes;
    return lanes.filter(l => laneTaskCount(l.key) > 0);
  }, [laneMode, lanes, laneMetadataTasksByLane]);

  // When hideEmptyColumns is on, filter out status columns with no tasks across all visible lanes.
  // While a task is being dragged we keep every column visible so empty statuses remain drop targets.
  const visibleStatuses = useMemo(() => {
    if (!hideEmptyColumns || hiddenColumnsRevealed) return statuses;
    return statuses.filter(status => {
      for (const statusMap of displayTasksByLane.values()) {
        if ((statusMap.get(status) ?? []).length > 0) return true;
      }
      return false;
    });
  }, [hideEmptyColumns, hiddenColumnsRevealed, statuses, displayTasksByLane]);

  const cancelHiddenColumnsReveal = () => {
    if (revealHiddenColumnsTimer.current !== null) clearTimeout(revealHiddenColumnsTimer.current);
    revealHiddenColumnsTimer.current = null;
  };

  const handleColumnDragStart = ({ status, laneId }: { status: string; laneId?: string | null }) => {
    setDragSourceStatus(status);
    setDragSourceLane(laneId ?? null);
    if (!hideEmptyColumns) return;
    // Adding the hidden columns changes the board layout, and Chromium aborts a native drag whose
    // dragstart handler does that: the card never becomes draggable. React commits this state
    // update synchronously inside the event, so the reveal has to wait for the next task, by which
    // time the browser has committed the drag.
    cancelHiddenColumnsReveal();
    revealHiddenColumnsTimer.current = setTimeout(() => {
      revealHiddenColumnsTimer.current = null;
      setHiddenColumnsRevealed(true);
    }, 0);
  };

  const handleColumnDragEnd = () => {
    cancelHiddenColumnsReveal();
    setDragSourceStatus(null);
    setDragSourceLane(null);
    setHiddenColumnsRevealed(false);
  };

  useEffect(() => cancelHiddenColumnsReveal, []);

  // Release lanes follow the milestone listing's date order. As on the Releases page, past ones fold away above the
  // upcoming ones and come back a few at a time; a release picked in the filter always shows.
  const laneDueDates = useMemo(() => new Map(milestoneEntities.map((milestone) => [milestoneKey(milestone.id), milestone.dueDate])), [milestoneEntities]);
  const releaseLanes = useMemo(() => {
    const { past, revealedCount, hiddenCount, upcoming } = splitReleases(
      visibleLanes.filter((lane) => !lane.isNoMilestone),
      (lane) => laneDueDates.get(milestoneKey(lane.milestone ?? '')),
      shownPastLanes,
      { alwaysShown: (lane) => milestoneFilter?.has(canonicalizeMilestone(lane.milestone)) ?? false },
    );
    const shownKeys = new Set([...visibleLanes.filter((lane) => lane.isNoMilestone), ...past, ...upcoming].map((lane) => lane.key));
    return {
      past,
      revealedCount,
      hiddenCount,
      upcoming,
      pastKeys: new Set(past.map((lane) => lane.key)),
      hiddenKeys: new Set(visibleLanes.filter((lane) => !shownKeys.has(lane.key)).map((lane) => lane.key)),
    };
  }, [visibleLanes, laneDueDates, shownPastLanes, milestoneFilter, canonicalizeMilestone]);

  // Only show lane headers when multiple lanes exist
  const shouldShowLaneHeaders = useMemo(() => {
    if (laneMode !== 'milestone') return false;
    return visibleLanes.length > 1;
  }, [laneMode, visibleLanes]);

  // Determine if a lane should be collapsed (respects milestoneFilter)
  const isLaneCollapsed = (laneKey: string, laneMilestone?: string): boolean => {
    // If user manually toggled, respect that
    if (collapsedLanes[laneKey] !== undefined) {
      return collapsedLanes[laneKey];
    }
    // When filtering by milestone, collapse all other lanes by default
    if (milestoneFilter && !milestoneFilter.has(canonicalizeMilestone(laneMilestone))) {
      return true;
    }
    // A past release opens as its header alone, like the compact past cards on the Releases page
    return releaseLanes.pastKeys.has(laneKey);
  };

  const getLaneLabel = (lane: typeof lanes[0]): string => {
    if (lane.isNoMilestone || !lane.milestone) {
      return 'Unassigned';
    }
    return lane.label;
  };

  const toggleLaneCollapse = (laneKey: string, laneMilestone?: string) => {
    const collapsed = isLaneCollapsed(laneKey, laneMilestone);
    setCollapsedLanes(prev => ({
      ...prev,
      [laneKey]: !collapsed,
    }));
  };

  // A card hidden by a filter, a collapsed lane or a folded parent is no longer part of what the user
  // sees, so it must not ride along in a batch move. Pruning here keeps the selection equal to the visible cards.
  useEffect(() => {
    const visibleIds = new Set(filteredTasks.map((task) => task.id));
    for (const taskId of foldedAwayIds) visibleIds.delete(taskId);
    if (laneMode === 'milestone') {
      for (const lane of lanes) {
        if (!isLaneCollapsed(lane.key, lane.milestone) && !releaseLanes.hiddenKeys.has(lane.key)) continue;
        const statusMap = displayTasksByLane.get(lane.key);
        if (!statusMap) continue;
        for (const laneTasks of statusMap.values()) {
          for (const task of laneTasks) visibleIds.delete(task.id);
        }
      }
    }
    setSelectedTaskIds((previous) => {
      const next = previous.filter((taskId) => visibleIds.has(taskId));
      return next.length === previous.length ? previous : next;
    });
    setSelectionAnchorId((previous) => (previous && visibleIds.has(previous) ? previous : null));
    // biome-ignore lint/correctness/useExhaustiveDependencies: isLaneCollapsed is a plain render-scope helper; its inputs are listed.
  }, [filteredTasks, foldedAwayIds, laneMode, lanes, displayTasksByLane, collapsedLanes, milestoneFilter, releaseLanes]);

  // Dynamic layout using flexbox:
  // - Columns are flex items with equal growth (flex-1) to divide space evenly
  // - A minimum width keeps columns readable; beyond available space, container scrolls horizontally
  // - Works uniformly for any number of columns without per-count conditionals

  const selectionProps = {
    selectedTaskIds,
    selectionAnchorId,
    onToggleTaskSelection: toggleTaskSelection,
    onSelectTaskRange: selectTaskRange,
    onBatchMove: handleBatchMove,
    isSelectionDragging,
    onSelectionDragChange: setIsSelectionDragging,
  };

  const renderLane = (lane: (typeof lanes)[number], isPast: boolean) => {
    const taskCount = laneTaskCount(lane.key);
    const progress = getLaneProgress(lane.key);
    const isCollapsed = isLaneCollapsed(lane.key, lane.milestone);

    return (
      <div key={lane.key} className={`rounded-lg border overflow-hidden ${isPast ? PAST_RELEASE_SURFACE : 'border-gray-200 dark:border-gray-700 bg-gray-50/30 dark:bg-gray-800/20'}`}>
        {/* Lane header inside the box */}
        {shouldShowLaneHeaders && (
          <button
            type="button"
            onClick={() => toggleLaneCollapse(lane.key, lane.milestone)}
            className={`w-full flex items-center justify-between gap-4 px-4 py-3 transition-colors duration-200 group ${isPast ? 'hover:bg-gray-200/50 dark:hover:bg-gray-800/60' : 'bg-gray-100/80 dark:bg-gray-800/60 hover:bg-gray-100 dark:hover:bg-gray-800'} ${!isCollapsed ? 'border-b border-gray-200 dark:border-gray-700' : ''}`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <svg
                className={`w-4 h-4 text-gray-500 dark:text-gray-400 transition-transform duration-200 ${isCollapsed ? '' : 'rotate-90'}`}
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
              </svg>
              <h3 className="text-base font-semibold text-gray-900 dark:text-gray-100 transition-colors duration-200 truncate">
                {getLaneLabel(lane)}
              </h3>
              <span className="shrink-0 px-2 py-0.5 text-xs font-medium rounded-circle bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300 transition-colors duration-200">
                {taskCount}
              </span>
              {isPast && <PastLabel />}
            </div>

            <ReleaseProgress value={progress} />
          </button>
        )}

        {/* Lane content - columns */}
        {!isCollapsed && (
          <div className="p-4">
            <div className="grid gap-4" style={{ gridTemplateColumns: `repeat(${visibleStatuses.length}, minmax(0, 1fr))` }}>
              {visibleStatuses.map((status) => (
                <div key={`${lane.key}-${status}`} className="min-w-0">
                  <TaskColumn
                    title={status}
                    tasks={getTasksForLane(lane.key, status)}
                    subtaskProgressByTaskId={subtaskProgressByTaskId}
                    onTaskUpdate={handleTaskUpdate}
                    onEditTask={onEditTask}
                    onTaskReorder={handleTaskReorder}
                    dragSourceStatus={dragSourceStatus}
                    dragSourceLane={dragSourceLane}
                    laneId={lane.key}
                    targetMilestone={lane.milestone ?? null}
                    priorityOrder={availablePriorities}
                    availableTypes={typeOptions}
                    availableProjects={projectOptions}
                    dateFormat={dateFormat}
                    onDragStart={handleColumnDragStart}
                    onDragEnd={handleColumnDragEnd}
                    onCleanup={status === terminalStatus ? () => setShowCleanupModal(true) : undefined}
                    grouped={grouped}
                    folding={folding}
                    {...selectionProps}
                  />
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: Escape already clears the selection for keyboard users.
    <div
      className="w-full"
      onClick={(event) => {
        if (selectedTaskIds.length > 0 && event.target === event.currentTarget) clearSelection();
      }}
    >
      {updateError && (
        <div className="mb-4 rounded-md bg-red-100 px-4 py-3 text-sm text-red-700 dark:bg-red-900/40 dark:text-red-200 transition-colors duration-200">
          {updateError}
        </div>
      )}
      <div className="mb-5 space-y-3">
        <ViewRow label="Board view controls" shown={filteredTasks.length} total={tasks.length} filters={taskFilters}>
          <FoldAllButton folding={folding} />
          <SegmentedControl
            aria-label="Board grouping"
            value={laneMode}
            onChange={onLaneChange}
            options={[
              { value: 'none', label: 'All Tasks' },
              {
                value: 'milestone',
                label: milestoneTerms.singular,
                disabled: !hasTasksWithMilestones,
                title: !hasTasksWithMilestones ? `No tasks have ${milestoneTerms.pluralLower}. Assign ${milestoneTerms.pluralLower} to tasks first.` : `Group tasks by ${milestoneTerms.singularLower}`,
              },
            ]}
          />
          <SubtaskLayoutControl size="sm" />
        </ViewRow>
        {selectedTaskIds.length > 0 && (
          <div
            className="flex flex-wrap items-center gap-3 rounded-lg border border-blue-300 dark:border-blue-600 bg-blue-50 dark:bg-blue-900/30 px-4 py-2 transition-colors duration-200"
            role="toolbar"
            aria-label="Task selection"
          >
            <span className="text-sm font-medium text-blue-900 dark:text-blue-100">
              {selectedTaskIds.length} selected
            </span>
            <label className="sr-only" htmlFor="batch-move-status">
              Move selected tasks to
            </label>
            <SelectControl
              id="batch-move-status"
              value={batchMoveStatus}
              onChange={(event) => setBatchMoveStatus(event.target.value)}
            >
              <option value="">Move to...</option>
              {statuses.map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </SelectControl>
            <button
              type="button"
              className={BOARD_FILTER_BUTTON_CLASS}
              disabled={!batchMoveStatus}
              onClick={() => handleBatchMove(batchMoveStatus)}
            >
              Move
            </button>
            <button type="button" className={BOARD_FILTER_BUTTON_CLASS} onClick={clearSelection}>
              Clear
            </button>
          </div>
        )}
      </div>

      {loadError ? (
        <div className="rounded-lg border border-red-200 bg-red-50 px-6 py-10 text-center dark:border-red-800 dark:bg-red-900/20" role="alert">
          <p className="font-medium text-red-700 dark:text-red-300">Failed to load tasks</p>
          <p className="mt-1 text-sm text-red-600 dark:text-red-400">{loadError.message}</p>
          {onRefreshData && (
            <button
              type="button"
              onClick={() => void onRefreshData()}
              className="mt-4 rounded-md bg-red-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-red-700 dark:bg-red-700 dark:hover:bg-red-600"
            >
              Retry
            </button>
          )}
        </div>
      ) : isLoading ? (
        <BoardLoadingSkeleton message={loadingMessage} columnCount={statuses.length} />
      ) : laneMode === 'milestone' ? (
        <div className="space-y-6">
          {visibleLanes.filter((lane) => lane.isNoMilestone).map((lane) => renderLane(lane, false))}
          <EarlierReleasesControl
            hiddenCount={releaseLanes.hiddenCount}
            shownCount={releaseLanes.revealedCount}
            onShowMore={() => setShownPastLanes((count) => count + PAST_RELEASES_STEP)}
            onHide={() => setShownPastLanes(0)}
            terms={milestoneTerms}
          />
          {releaseLanes.past.map((lane) => renderLane(lane, true))}
          {releaseLanes.past.length > 0 && releaseLanes.upcoming.length > 0 && <TodayLine />}
          {releaseLanes.upcoming.map((lane) => renderLane(lane, false))}
        </div>
      ) : (
        <div className="overflow-x-auto pb-2">
          <div className="flex flex-row flex-nowrap gap-4 w-full">
            {visibleStatuses.map((status) => (
              <div key={status} className="flex-1 min-w-[16rem]">
                <TaskColumn
                  title={status}
                  tasks={getTasksForLane(DEFAULT_LANE_KEY, status)}
                  subtaskProgressByTaskId={subtaskProgressByTaskId}
                  onTaskUpdate={handleTaskUpdate}
                  onEditTask={onEditTask}
                  onTaskReorder={handleTaskReorder}
                  dragSourceStatus={dragSourceStatus}
                  dragSourceLane={dragSourceLane}
                  laneId={DEFAULT_LANE_KEY}
                  priorityOrder={availablePriorities}
                  availableTypes={typeOptions}
                  availableProjects={projectOptions}
                  dateFormat={dateFormat}
                  onDragStart={handleColumnDragStart}
                  onDragEnd={handleColumnDragEnd}
                  onCleanup={status === terminalStatus ? () => setShowCleanupModal(true) : undefined}
                  grouped={grouped}
                  folding={folding}
                  {...selectionProps}
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Cleanup Modal */}
      <CleanupModal
        isOpen={showCleanupModal}
        onClose={() => setShowCleanupModal(false)}
        onSuccess={handleCleanupSuccess}
        dateFormat={dateFormat}
      />

      {/* Cleanup Success Toast */}
      {cleanupSuccessMessage && (
        <SuccessToast
          message={cleanupSuccessMessage}
          onDismiss={() => setCleanupSuccessMessage(null)}
          icon={
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          }
        />
      )}
    </div>
  );
};

export default Board;
