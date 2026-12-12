import { useEffect, useState } from 'react';
import Board from './Board';
import { type Milestone, type Task } from '../../types';
import { resolveProjectValue } from '../../utils/project-config';
import { resolveTaskTypeValue } from '../../utils/task-type-config';
import { type LaneMode } from '../lib/lanes';
import { useSchema } from './schema/SchemaProvider.tsx';
import type { FieldValue as RegistryFieldValue } from '../../schema/field-registry.ts';
import TaskFilterDock from './schema/TaskFilterDock.tsx';
import { useSharedFilterParams } from './schema/useSharedFilterParams.ts';

interface BoardPageProps {
	onEditTask: (task: Task) => void;
	onNewTask: () => void;
	tasks: Task[];
	onRefreshData?: () => Promise<void>;
	onTasksUpdated?: (tasks: Task[], requestTask: Task) => void;
	statuses: string[];
	milestones: string[];
	availableLabels: string[];
	milestoneEntities: Milestone[];
	archivedMilestones: Milestone[];
	isLoading: boolean;
	loadingMessage?: string | null;
	loadError?: Error | null;
	hideEmptyColumns?: boolean;
	dateFormat?: string;
	availablePriorities?: string[];
	availableTypes?: string[];
	availableProjects?: string[];
}

export default function BoardPage({
	onEditTask,
	onNewTask,
	tasks,
	onRefreshData,
	onTasksUpdated,
	statuses,
	milestones,
	availableLabels,
	milestoneEntities,
	archivedMilestones,
	isLoading,
	loadingMessage,
	loadError,
	hideEmptyColumns,
	dateFormat,
	availablePriorities,
	availableTypes,
	availableProjects,
}: BoardPageProps) {
	const { schema } = useSchema();
	const [searchParams, setSearchParams] = useSharedFilterParams();
	const schemaFilterKeys = schema.ui.task_filters.filter((key) => schema.fields[key] && !schema.fields[key]?.hidden);
	const schemaFilters = Object.fromEntries(schemaFilterKeys.map((key) => {
		const field = schema.fields[key];
		const raw = key === 'status' ? searchParams.getAll('status').join(',') : searchParams.get(key) ?? (key === 'labels' ? searchParams.getAll('label').join(',') : '');
		if (!raw) return [key, null];
		if (key === 'status') return [key, raw.split(',').map((value) => field?.values?.find((choice) => choice.toLowerCase() === value.toLowerCase()) ?? value)];
		if (key !== 'assignee' && (field?.type === 'string-list' || field?.type === 'multi-enum' || field?.type === 'user-list')) return [key, raw.split(',').map((value) => value.trim()).filter(Boolean)];
		if (field?.type === 'enum') return [key, field.values?.find((value) => value.toLowerCase() === raw.toLowerCase()) ?? null];
		if (field?.type === 'number') return [key, Number(raw)];
		if (field?.type === 'bool') return [key, raw === 'true' ? true : raw === 'false' ? false : null];
		return [key, raw];
	})) as Record<string, RegistryFieldValue | null>;
	useEffect(() => {
		if (isLoading) return;
		const corrections = schemaFilterKeys.flatMap((key) => {
			if (schema.fields[key]?.type !== 'enum' || ['priority', 'type', 'project'].includes(key)) return [];
			const raw = searchParams.get(key);
			if (!raw) return [];
			const canonical = schema.fields[key]?.values?.find((value) => value.toLowerCase() === raw.toLowerCase()) ?? null;
			return canonical === raw ? [] : [{ key, canonical }];
		});
		if (!corrections.length) return;
		setSearchParams((params) => {
			for (const { key, canonical } of corrections) {
				if (canonical) params.set(key, canonical);
				else params.delete(key);
			}
			return params;
		}, { replace: true });
	}, [schema, searchParams, isLoading, setSearchParams]);
	const [highlightTaskId, setHighlightTaskId] = useState<string | null>(null);
	const [laneMode, setLaneMode] = useState<LaneMode>('none');
	const [milestoneFilter, setMilestoneFilter] = useState<string | null>(null);
	const laneStorageKey = 'backlog.board.lane';

	useEffect(() => {
		const storedLane = typeof window !== 'undefined' ? window.localStorage.getItem(laneStorageKey) : null;
		const paramLane = searchParams.get('lane');
		const paramMilestone = schema.ui.task_filters.includes('milestone') ? searchParams.get('milestone') : null;
		const parseLane = (value: string | null): LaneMode | null => {
			if (value === 'milestone') return 'milestone';
			if (value === 'none') return 'none';
			return null;
		};
		const nextLane = parseLane(paramLane) ?? parseLane(storedLane) ?? 'none';
		setLaneMode((current) => (current === nextLane ? current : nextLane));
		setMilestoneFilter(paramMilestone);
		if (typeof window !== 'undefined') {
			window.localStorage.setItem(laneStorageKey, nextLane);
		}
	}, [searchParams]);

	useEffect(() => {
		const highlight = searchParams.get('highlight');
		if (highlight) {
			setHighlightTaskId(highlight);
			// Clear the highlight parameter after setting it
			setSearchParams(params => {
				params.delete('highlight');
				return params;
			}, { replace: true });
		}
	}, [searchParams, setSearchParams]);

	// Clear highlight after it's been used
	const handleEditTask = (task: Task) => {
		setHighlightTaskId(null); // Clear highlight so popup doesn't reopen
		onEditTask(task);
	};

	const handleLaneChange = (mode: LaneMode) => {
		setLaneMode(mode);
		if (typeof window !== 'undefined') {
			window.localStorage.setItem(laneStorageKey, mode);
		}
		setSearchParams(params => {
			if (mode === 'none') {
				params.delete('lane');
			} else {
				params.set('lane', mode);
			}
			return params;
		}, { replace: true });
	};

	const filterAssignee = searchParams.get('assignee') ?? '';
	const filterLabels = [
		...searchParams.getAll('label'),
		...searchParams.getAll('labels').flatMap((value) => value.split(',')),
	].map((label) => label.trim()).filter((label) => label.length > 0);
	const rawFilterPriority = searchParams.get('priority') ?? '';
	const filterPriority = schema.fields.priority?.values?.find((value) => value.toLowerCase() === rawFilterPriority.toLowerCase()) ?? '';
	const rawFilterType = searchParams.get('type') ?? '';
	const filterType = resolveTaskTypeValue(rawFilterType, schema.fields.type?.values) ?? '';
	const rawFilterProject = searchParams.get('project') ?? '';
	const filterProject = resolveProjectValue(rawFilterProject, schema.fields.project?.values) ?? '';

	useEffect(() => {
		if (
			isLoading ||
			(rawFilterPriority === filterPriority && rawFilterType === filterType && rawFilterProject === filterProject)
		) {
			return;
		}
		setSearchParams(params => {
			if (filterPriority) {
				params.set('priority', filterPriority);
			} else {
				params.delete('priority');
			}
			if (filterType) {
				params.set('type', filterType);
			} else {
				params.delete('type');
			}
			if (filterProject) {
				params.set('project', filterProject);
			} else {
				params.delete('project');
			}
			return params;
		}, { replace: true });
	}, [
		filterPriority,
		filterType,
		filterProject,
		isLoading,
		rawFilterPriority,
		rawFilterType,
		rawFilterProject,
		setSearchParams,
	]);

	return (
		<div className="page-shell transition-colors duration-200">
			<Board
				onEditTask={handleEditTask}
				onNewTask={onNewTask}
				highlightTaskId={highlightTaskId}
				tasks={tasks}
				onRefreshData={onRefreshData}
				onTasksUpdated={onTasksUpdated}
				statuses={statuses}
				milestones={milestones}
				milestoneEntities={milestoneEntities}
				archivedMilestones={archivedMilestones}
				isLoading={isLoading}
				loadingMessage={loadingMessage}
				loadError={loadError}
				availableLabels={availableLabels}
				laneMode={laneMode}
				onLaneChange={handleLaneChange}
				milestoneFilter={milestoneFilter}
				filterAssignee={filterAssignee}
				filterLabels={filterLabels}
				filterPriority={filterPriority}
				availablePriorities={availablePriorities}
				filterType={filterType}
				availableTypes={availableTypes}
				filterProject={filterProject}
				schemaFilters={schemaFilters}
				filterDock={<TaskFilterDock tasks={tasks} milestones={milestoneEntities} availableLabels={availableLabels} />}
				filterExcludedStatuses={schema.ui.task_filters.includes('exclude_status') ? [...searchParams.getAll('excludeStatus'), ...searchParams.getAll('excludeStatuses').flatMap((value) => value.split(','))] : []}
				filterOverdue={schema.ui.task_filters.includes('overdue') && searchParams.get('overdue') === '1'}
				availableProjects={availableProjects}
				hideEmptyColumns={hideEmptyColumns}
				dateFormat={dateFormat}
			/>
		</div>
	);
}
