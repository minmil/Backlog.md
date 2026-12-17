import React, { useEffect, useMemo, useState, useCallback } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { apiClient } from "../lib/api";
import { buildMilestoneBuckets, collectArchivedMilestoneKeys, milestoneCanonicalizer, milestoneKey } from "../utils/milestones";
import { type Milestone, type MilestoneBucket, type Task } from "../../types";
import { createTaskSearchIndex } from "../../utils/task-search";
import MilestoneTaskRow from "./MilestoneTaskRow";
import Modal from "./Modal";
import MilestonePicker from "./schema/MilestonePicker.tsx";
import StoredDate from "./StoredDate";
import { useSchema } from "./schema/SchemaProvider.tsx";
import { enumDotClass } from "./schema/EnumBadge.tsx";
import { milestoneTerminology } from "../utils/milestone-terminology.ts";
import { isTerminalStatus } from "../../utils/terminal-status.ts";
import { NO_VALUE, taskMatchesFilters } from "../../utils/task-filters.ts";
import { useTaskFilters } from "../hooks/useTaskFilters.ts";
import { FilterPills, TopBarFilters } from "./TaskFilterControls.tsx";
import { taskFieldWidth } from "./task-table-layout.ts";
import CloseIcon from "./CloseIcon.tsx";
import ReleaseCalendar, { CalendarNav, type CalendarItems, currentMonth } from "./ReleaseCalendar.tsx";
import SegmentedControl from "./SegmentedControl.tsx";
import { EarlierReleasesControl, isPastRelease, PAST_RELEASE_SURFACE, PAST_RELEASES_STEP, PastLabel, ReleaseProgress, splitReleases, TodayLine } from "./ReleaseTimeline.tsx";

type RemoveTaskHandling = "clear" | "reassign";

const rebuildFilteredBucket = (
	bucket: MilestoneBucket,
	filteredTasks: Task[],
	statuses: string[],
): MilestoneBucket => {
	const counts: Record<string, number> = {};
	for (const status of statuses) {
		counts[status] = 0;
	}
	for (const task of filteredTasks) {
		const status = task.status ?? "";
		counts[status] = (counts[status] ?? 0) + 1;
	}

	const doneCount = filteredTasks.filter((task) => isTerminalStatus(task.status, statuses)).length;
	const progress = filteredTasks.length > 0 ? Math.round((doneCount / filteredTasks.length) * 100) : 0;

	return {
		...bucket,
		tasks: filteredTasks,
		statusCounts: counts,
		total: filteredTasks.length,
		doneCount,
		progress,
	};
};

interface MilestonesPageProps {
	tasks: Task[];
	statuses: string[];
	milestoneEntities: Milestone[];
	archivedMilestones: Milestone[];
	onEditTask: (task: Task) => void;
	onRefreshData?: () => Promise<void>;
	dateFormat?: string;
}

const RELEASES_VIEWS = ["timeline", "calendar"] as const;
const CALENDAR_ITEMS = ["releases", "tasks"] as const satisfies readonly CalendarItems[];
const releaseCardId = (bucketKey: string) => `release-${bucketKey.replace(/[^a-zA-Z0-9_-]/g, "-")}`;

/** A choice kept in the URL as `name`; without one there, the last value picked on this page, else the first. */
function useRememberedParam<T extends string>(name: string, values: readonly [T, ...T[]]): [T, (next: T) => void] {
	const [searchParams, setSearchParams] = useSearchParams();
	const storageKey = `backlog.releases.${name}`;
	const stored = typeof window !== "undefined" ? window.localStorage?.getItem(storageKey) : null;
	const value = values.find((option) => option === searchParams.get(name)) ?? values.find((option) => option === stored) ?? values[0];
	const change = useCallback(
		(next: T) => {
			if (typeof window !== "undefined") window.localStorage?.setItem(storageKey, next);
			setSearchParams(
				(params) => {
					params.set(name, next);
					return params;
				},
				{ replace: true },
			);
		},
		[name, storageKey, setSearchParams],
	);
	return [value, change];
}

const MilestonesPage: React.FC<MilestonesPageProps> = ({
	tasks,
	statuses,
	milestoneEntities,
	archivedMilestones,
	onEditTask,
	onRefreshData,
	dateFormat,
}) => {
	const { schema, registry } = useSchema();
	const milestoneTerms = milestoneTerminology(schema);
	const columns = schema.ui.milestone_tasks.columns.filter((key) => schema.fields[key] && (!schema.fields[key]?.hidden || key === "id"));
	const activeTasks = tasks.filter((task) => task.source !== "archived");
	const longestId = Math.max(2, ...activeTasks.map((task) => task.id.length));
	// Enum columns other than status and priority (sized from their configured values) fit their longest shown value.
	const longestValue = (key: string) => Math.max(schema.fields[key]?.label?.length ?? key.length, ...activeTasks.map((task) => String(registry.getField(task, key) ?? "").length));
	const columnWidths = columns.map((key) => {
		if (key === "id") return `max(3.5rem, calc(${longestId}ch + 1.25rem))`;
		if (key === "title") return "clamp(18rem, 25vw, 30rem)";
		if (schema.fields[key]?.type === "enum" && key !== "status" && key !== "priority") return `max(8rem, calc(${Math.ceil(longestValue(key) * 0.8)}ch + 2.5rem))`;
		return taskFieldWidth(key, schema, schema.ui.milestone_tasks.user_display);
	});
	const gridTemplateColumns = `1.5rem ${columnWidths.join(" ")}`;
	const taskTableMinWidth = `calc(${3 + columns.length * 0.75}rem${columnWidths.map((width) => ` + ${width}`).join("")})`;
	const renderTaskTableHeader = () => <div
		className="grid gap-3 px-3 py-2 bg-gray-50 dark:bg-gray-700/50 border-b border-gray-200 dark:border-gray-700 font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider"
		style={{ gridTemplateColumns, minWidth: taskTableMinWidth }}
	>
		<div className="w-6" />
		{columns.map((key) => <div key={key} className={`text-xs ${key === "status" || key === "priority" ? "text-center" : ""}`}>{schema.fields[key]?.label ?? (key === "id" ? "ID" : `${key.charAt(0).toUpperCase()}${key.slice(1)}`)}</div>)}
	</div>;
	const [newMilestone, setNewMilestone] = useState("");
	const [newMilestoneDueDate, setNewMilestoneDueDate] = useState("");
	const [error, setError] = useState<string | null>(null);
	const [success, setSuccess] = useState<string | null>(null);
	const [isSaving, setIsSaving] = useState(false);
	const [showAddModal, setShowAddModal] = useState(false);
	const [expandedBuckets, setExpandedBuckets] = useState<Record<string, boolean>>({});
	const [draggedTask, setDraggedTask] = useState<Task | null>(null);
	const [dropTargetKey, setDropTargetKey] = useState<string | null>(null);
	const [showAllUnassigned, setShowAllUnassigned] = useState(false);
	const [shownPastCount, setShownPastCount] = useState(0);
	const [archivingMilestoneKey, setArchivingMilestoneKey] = useState<string | null>(null);
	const [savingMilestoneKey, setSavingMilestoneKey] = useState<string | null>(null);
	const [removingMilestoneKey, setRemovingMilestoneKey] = useState<string | null>(null);
	const [editingBucket, setEditingBucket] = useState<MilestoneBucket | null>(null);
	const [editMilestoneName, setEditMilestoneName] = useState("");
	const [editMilestoneDueDate, setEditMilestoneDueDate] = useState("");
	const [removingBucket, setRemovingBucket] = useState<MilestoneBucket | null>(null);
	const [removeTaskHandling, setRemoveTaskHandling] = useState<RemoveTaskHandling>("clear");
	const [removeReassignTo, setRemoveReassignTo] = useState("");
	const [modalError, setModalError] = useState<string | null>(null);
	const [searchQuery, setSearchQuery] = useState("");
	const [view, changeView] = useRememberedParam("view", RELEASES_VIEWS);
	const [calendarItems, changeCalendarItems] = useRememberedParam("calendar", CALENDAR_ITEMS);
	const [calendarMonth, setCalendarMonth] = useState(currentMonth);
	// The page lists tasks the way All Tasks does, so it offers All Tasks' filters, carried between the views.
	const taskFilters = useTaskFilters("task_list", tasks, undefined, milestoneEntities);
	const { filters } = taskFilters;
	const [focusedReleaseKey, setFocusedReleaseKey] = useState<string | null>(null);

	const archivedMilestoneIds = useMemo(
		() => collectArchivedMilestoneKeys(archivedMilestones, milestoneEntities),
		[archivedMilestones, milestoneEntities],
	);
	const allMilestoneEntities = useMemo(
		() => [...milestoneEntities, ...archivedMilestones],
		[milestoneEntities, archivedMilestones],
	);
	const buckets = useMemo(
		() => buildMilestoneBuckets(tasks, milestoneEntities, statuses, { archivedMilestoneIds, archivedMilestones }),
		[tasks, milestoneEntities, statuses, archivedMilestoneIds, archivedMilestones],
	);
	const searchQueryTrimmed = searchQuery.trim();
	const isSearchActive = searchQueryTrimmed.length > 0;
	const canonicalizeMilestone = useMemo(
		() => milestoneCanonicalizer(milestoneEntities, archivedMilestones),
		[milestoneEntities, archivedMilestones],
	);
	// A release filter also picks the releases shown: "is" keeps the ones it names, "is not" leaves them out. "" is Unassigned.
	const releaseFilters = useMemo(
		() =>
			filters
				.filter((filter) => filter.key === "milestone")
				.map((filter) => ({
					not: filter.not,
					keys: new Set(filter.values.map((value) => (value === NO_VALUE ? "" : canonicalizeMilestone(value)))),
				})),
		[filters, canonicalizeMilestone],
	);
	const isReleaseShown = useCallback(
		(bucket: MilestoneBucket) => {
			const key = bucket.isNoMilestone ? "" : canonicalizeMilestone(bucket.milestone ?? "");
			return releaseFilters.every((filter) => filter.keys.has(key) !== filter.not);
		},
		[releaseFilters, canonicalizeMilestone],
	);
	const defaultExpandedByBucketKey = useMemo(() => {
		const map: Record<string, boolean> = {};
		for (const bucket of buckets) {
			map[bucket.key] = bucket.total > 0 && bucket.total <= 8;
		}
		return map;
	}, [buckets]);
	const visibleBuckets = useMemo(() => {
		if (!isSearchActive && filters.length === 0) {
			return buckets;
		}

		// The shared task index, so a query means here what it means in the CLI, the TUI, and the
		// rest of the web. The buckets are already loaded, so this filters them in place.
		const matchedTaskIds = isSearchActive
			? new Set(
					createTaskSearchIndex(buckets.flatMap((bucket) => bucket.tasks))
						.search({ query: searchQueryTrimmed })
						.map((task) => task.id),
				)
			: null;

		return buckets.map((bucket) => {
			const filteredTasks = bucket.tasks.filter(
				(task) =>
					(!matchedTaskIds || matchedTaskIds.has(task.id)) &&
					taskMatchesFilters(registry, task, filters, canonicalizeMilestone),
			);
			return rebuildFilteredBucket(bucket, filteredTasks, statuses);
		});
	}, [buckets, isSearchActive, searchQueryTrimmed, filters, registry, canonicalizeMilestone, statuses]);

	const dueDateByKey = useMemo(
		() => new Map(allMilestoneEntities.map((milestone) => [milestoneKey(milestone.id), milestone.dueDate])),
		[allMilestoneEntities],
	);
	const dueDateOf = useCallback((bucket: MilestoneBucket) => dueDateByKey.get(milestoneKey(bucket.milestone ?? "")), [dueDateByKey]);
	// Buckets arrive in the milestone listing's date order. Past releases fold away above the upcoming ones; a search
	// brings back every past release it matches, and a release filter every past release it picks.
	const { unassignedBucket, releases, pastReleases, revealedPastCount, hiddenPastCount, upcomingReleases } = useMemo(() => {
		const releases = visibleBuckets.filter(
			(bucket) =>
				!bucket.isNoMilestone &&
				isReleaseShown(bucket) &&
				(!isSearchActive || bucket.total > 0 || !isPastRelease(dueDateOf(bucket))),
		);
		const picksReleases = releaseFilters.some((filter) => !filter.not);
		const { past, revealedCount, hiddenCount, upcoming } = splitReleases(
			releases,
			dueDateOf,
			isSearchActive ? releases.length : shownPastCount,
			{ alwaysShown: () => picksReleases },
		);
		return {
			unassignedBucket: visibleBuckets.find((bucket) => bucket.isNoMilestone && isReleaseShown(bucket)),
			releases,
			pastReleases: past,
			revealedPastCount: revealedCount,
			hiddenPastCount: hiddenCount,
			upcomingReleases: upcoming,
		};
	}, [visibleBuckets, dueDateOf, isSearchActive, shownPastCount, isReleaseShown, releaseFilters]);
	// A release picked on the calendar opens in the timeline: brought back if past, its tasks shown, scrolled to.
	const openInTimeline = (bucket: MilestoneBucket) => {
		const allPast = releases.filter((release) => isPastRelease(dueDateOf(release)));
		const index = allPast.indexOf(bucket);
		if (index >= 0) {
			const needed = Math.ceil((allPast.length - index) / PAST_RELEASES_STEP) * PAST_RELEASES_STEP;
			setShownPastCount((count) => Math.max(count, needed));
		}
		setExpandedBuckets((current) => ({ ...current, [bucket.key]: true }));
		setFocusedReleaseKey(bucket.key);
		changeView("timeline");
	};
	useEffect(() => {
		if (!focusedReleaseKey || view !== "timeline") return;
		document.getElementById(releaseCardId(focusedReleaseKey))?.scrollIntoView({ block: "start", behavior: "smooth" });
		setFocusedReleaseKey(null);
	}, [focusedReleaseKey, view]);
	const removeReassignOptions = useMemo(() => {
		const currentMilestoneId = removingBucket?.milestone;
		return milestoneEntities.filter(
			(milestone) => !currentMilestoneId || milestoneKey(milestone.id) !== milestoneKey(currentMilestoneId),
		);
	}, [milestoneEntities, removingBucket]);

	// Drag and drop handlers
	const handleDragStart = useCallback((e: React.DragEvent, task: Task) => {
		setDraggedTask(task);
		e.dataTransfer.effectAllowed = "move";
		e.dataTransfer.setData("text/plain", task.id);
		// Add dragging class for visual feedback
		if (e.currentTarget instanceof HTMLElement) {
			e.currentTarget.style.opacity = "0.5";
		}
	}, []);

	const handleDragEnd = useCallback((e: React.DragEvent) => {
		setDraggedTask(null);
		setDropTargetKey(null);
		if (e.currentTarget instanceof HTMLElement) {
			e.currentTarget.style.opacity = "1";
		}
	}, []);

	const handleDragOver = useCallback((e: React.DragEvent, bucketKey: string) => {
		e.preventDefault();
		e.dataTransfer.dropEffect = "move";
		setDropTargetKey(bucketKey);
	}, []);

	const handleDragLeave = useCallback(() => {
		setDropTargetKey(null);
	}, []);

	const handleDrop = useCallback(async (e: React.DragEvent, targetMilestone: string | undefined) => {
		e.preventDefault();
		setDropTargetKey(null);

		if (!draggedTask) return;

		// Don't do anything if dropping on same milestone
		if (draggedTask.milestone === targetMilestone) {
			setDraggedTask(null);
			return;
		}

		try {
			await apiClient.updateTask(draggedTask.id, { milestone: targetMilestone });
			if (onRefreshData) {
				await onRefreshData();
			}
		} catch (err) {
			console.error("Failed to update task milestone:", err);
		}

		setDraggedTask(null);
	}, [draggedTask, onRefreshData]);

	const handleNewMilestoneChange = (value: string) => {
		setNewMilestone(value);
		if (error) setError(null);
		if (success) setSuccess(null);
	};

	// The top bar's create menu comes here with `addMilestone` in the route state to open the add dialog. Clearing the
	// state keeps a reload or a step back from opening it again.
	const location = useLocation();
	const navigate = useNavigate();
	const addRequested = Boolean((location.state as { addMilestone?: boolean } | null)?.addMilestone);
	useEffect(() => {
		if (!addRequested) return;
		setShowAddModal(true);
		navigate({ pathname: location.pathname, search: location.search }, { replace: true, state: null });
	}, [addRequested, location.pathname, location.search, navigate]);

	const closeAddModal = () => {
		setShowAddModal(false);
		setNewMilestone("");
		setNewMilestoneDueDate("");
		setError(null);
	};

	const handleAddMilestone = async (event?: React.FormEvent<HTMLFormElement>) => {
		event?.preventDefault();
		const value = newMilestone.trim();
		if (!value) {
			setError(`${milestoneTerms.singular} name cannot be empty.`);
			setSuccess(null);
			return;
		}

		setIsSaving(true);
		setError(null);
		setSuccess(null);
		try {
			await apiClient.createMilestone(value, undefined, newMilestoneDueDate || undefined);
			setNewMilestone("");
			setNewMilestoneDueDate("");
			setSuccess(`Added ${milestoneTerms.singularLower} "${value}"`);
			setShowAddModal(false);
			if (onRefreshData) {
				await onRefreshData();
			}
			setTimeout(() => setSuccess(null), 3000);
		} catch (err) {
			console.error("Failed to add milestone:", err);
			setError(err instanceof Error ? err.message : `Failed to add ${milestoneTerms.singularLower}.`);
		} finally {
			setIsSaving(false);
		}
	};

	const handleArchiveMilestone = useCallback(
		async (bucket: MilestoneBucket) => {
			if (!bucket.milestone) return;

			const label = bucket.label || bucket.milestone;
			const confirmed = window.confirm(
				`Archive ${milestoneTerms.singularLower} "${label}"? This moves it to backlog/archive/milestones and hides it from the ${milestoneTerms.pluralLower} view.`,
			);
			if (!confirmed) return;

			setArchivingMilestoneKey(bucket.key);
			setError(null);
			setSuccess(null);
			try {
				await apiClient.archiveMilestone(bucket.milestone);
				setSuccess(`Archived ${milestoneTerms.singularLower} "${label}"`);
				if (onRefreshData) {
					await onRefreshData();
				}
				setTimeout(() => setSuccess(null), 3000);
			} catch (err) {
				console.error("Failed to archive milestone:", err);
				setError(err instanceof Error ? err.message : `Failed to archive ${milestoneTerms.singularLower}.`);
			} finally {
				setArchivingMilestoneKey(null);
			}
		},
		[onRefreshData, milestoneTerms.singularLower, milestoneTerms.pluralLower],
	);

	const findDuplicateMilestone = (title: string, currentMilestoneId?: string): Milestone | undefined => {
		const titleKey = milestoneKey(title);
		if (!titleKey) return undefined;
		return milestoneEntities.find((milestone) => {
			if (currentMilestoneId && milestoneKey(milestone.id) === milestoneKey(currentMilestoneId)) {
				return false;
			}
			return milestoneKey(milestone.title) === titleKey || milestoneKey(milestone.id) === titleKey;
		});
	};

	const openEditModal = (bucket: MilestoneBucket) => {
		if (!bucket.milestone) return;
		setEditingBucket(bucket);
		setEditMilestoneName(bucket.label || bucket.milestone);
		const milestone = milestoneEntities.find((candidate) => milestoneKey(candidate.id) === milestoneKey(bucket.milestone));
		setEditMilestoneDueDate(milestone?.dueDate ?? "");
		setModalError(null);
		setError(null);
		setSuccess(null);
	};

	const closeEditModal = () => {
		setEditingBucket(null);
		setEditMilestoneName("");
		setEditMilestoneDueDate("");
		setModalError(null);
	};

	const handleEditMilestoneNameChange = (value: string) => {
		setEditMilestoneName(value);
		if (modalError) setModalError(null);
		if (error) setError(null);
		if (success) setSuccess(null);
	};

	const handleUpdateMilestone = async (event?: React.FormEvent<HTMLFormElement>) => {
		event?.preventDefault();
		const bucket = editingBucket;
		if (!bucket?.milestone) return;

		const value = editMilestoneName.trim();
		if (!value) {
			setModalError(`${milestoneTerms.singular} name cannot be empty.`);
			return;
		}

		const duplicate = findDuplicateMilestone(value, bucket.milestone);
		if (duplicate) {
			setModalError(`${milestoneTerms.singular} "${duplicate.title}" already exists.`);
			return;
		}

		const previousLabel = bucket.label || bucket.milestone;
		setSavingMilestoneKey(bucket.key);
		setModalError(null);
		setError(null);
		setSuccess(null);
		try {
			await apiClient.updateMilestone(bucket.milestone, value, editMilestoneDueDate || null);
			closeEditModal();
			setSuccess(previousLabel === value ? `Updated ${milestoneTerms.singularLower} "${value}"` : `Renamed ${milestoneTerms.singularLower} "${previousLabel}" to "${value}"`);
			if (onRefreshData) {
				await onRefreshData();
			}
			setTimeout(() => setSuccess(null), 3000);
		} catch (err) {
			console.error("Failed to update milestone:", err);
			setModalError(err instanceof Error ? err.message : `Failed to update ${milestoneTerms.singularLower}.`);
		} finally {
			setSavingMilestoneKey(null);
		}
	};

	const openRemoveModal = (bucket: MilestoneBucket) => {
		if (!bucket.milestone) return;
		const fallbackMilestone = milestoneEntities.find(
			(milestone) => milestoneKey(milestone.id) !== milestoneKey(bucket.milestone),
		);
		setRemovingBucket(bucket);
		setRemoveTaskHandling("clear");
		setRemoveReassignTo(fallbackMilestone?.id ?? "");
		setModalError(null);
		setError(null);
		setSuccess(null);
	};

	const closeRemoveModal = () => {
		setRemovingBucket(null);
		setRemoveTaskHandling("clear");
		setRemoveReassignTo("");
		setModalError(null);
	};

	const handleRemoveMilestone = async () => {
		const bucket = removingBucket;
		if (!bucket?.milestone) return;
		const selectedTaskHandling = removeTaskHandling;
		const selectedReassignTo = removeReassignTo.trim();
		if (selectedTaskHandling === "reassign" && !selectedReassignTo) {
			setModalError(`Choose a ${milestoneTerms.singularLower} to reassign tasks to.`);
			return;
		}

		const label = bucket.label || bucket.milestone;
		setRemovingMilestoneKey(bucket.key);
		setModalError(null);
		setError(null);
		setSuccess(null);
		try {
			await apiClient.removeMilestone(bucket.milestone, {
				taskHandling: selectedTaskHandling,
				reassignTo: selectedTaskHandling === "reassign" ? selectedReassignTo : undefined,
			});
			closeRemoveModal();
			setSuccess(
				selectedTaskHandling === "reassign"
					? `Removed ${milestoneTerms.singularLower} "${label}" and reassigned its tasks`
					: `Removed ${milestoneTerms.singularLower} "${label}" and left its tasks unassigned`,
			);
			if (onRefreshData) {
				await onRefreshData();
			}
			setTimeout(() => setSuccess(null), 3000);
		} catch (err) {
			console.error("Failed to remove milestone:", err);
			setModalError(err instanceof Error ? err.message : `Failed to remove ${milestoneTerms.singularLower}.`);
		} finally {
			setRemovingMilestoneKey(null);
		}
	};

	const getStatusBadgeClass = (status?: string | null) => {
		const normalized = (status ?? "").toLowerCase();
		if (isTerminalStatus(status, statuses)) {
			return "bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300";
		}
		if (normalized.includes("progress")) {
			return "bg-blue-100 dark:bg-blue-900/50 text-blue-700 dark:text-blue-300";
		}
		return "bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300";
	};

	const getPriorityBadgeClass = (priority?: string) => {
		switch (priority?.toLowerCase()) {
			case "high":
				return "bg-red-100 dark:bg-red-900/50 text-red-700 dark:text-red-300";
			case "medium":
				return "bg-yellow-100 dark:bg-yellow-900/50 text-yellow-700 dark:text-yellow-300";
			case "low":
				return "bg-green-100 dark:bg-green-900/50 text-green-700 dark:text-green-300";
			default:
				return "";
		}
	};


	const getInlineStatusClass = (status: string) => {
		const normalized = status.toLowerCase();
		if (isTerminalStatus(status, statuses)) return "text-emerald-700 dark:text-emerald-300";
		if (normalized.includes("progress")) return "text-blue-700 dark:text-blue-300";
		return "text-gray-600 dark:text-gray-400";
	};

	const getSortedTasks = (bucketTasks: Task[]) => {
		return bucketTasks.slice().sort((a, b) => {
			// Completed tasks go to the bottom
			const aDone = isTerminalStatus(a.status, statuses);
			const bDone = isTerminalStatus(b.status, statuses);
			if (aDone !== bDone) return aDone ? 1 : -1;
			// Sort by created date descending (newest first)
			const aDate = a.createdDate ?? "";
			const bDate = b.createdDate ?? "";
			return bDate.localeCompare(aDate);
		});
	};

	const safeIdSegment = (value: string) => value.replace(/[^a-zA-Z0-9_-]/g, "-");

	// Render a milestone card (drop target)
	const renderMilestoneCard = (bucket: MilestoneBucket, isPast: boolean) => {
		const isEmpty = bucket.total === 0;
		const progress = bucket.total > 0 ? Math.round((bucket.doneCount / bucket.total) * 100) : 0;
		// A past release shows as a compact card until its tasks are asked for.
		const defaultExpanded = !isPast && (defaultExpandedByBucketKey[bucket.key] ?? (bucket.total > 0 && bucket.total <= 8));
		const isExpanded = expandedBuckets[bucket.key] ?? defaultExpanded;
		const listId = `milestone-${safeIdSegment(bucket.key)}`;
		const sortedTasks = getSortedTasks(bucket.tasks);
		const isDropTarget = dropTargetKey === bucket.key;
		const isDragging = draggedTask !== null;
		const isArchiving = archivingMilestoneKey === bucket.key;
		const isSavingMilestone = savingMilestoneKey === bucket.key;
		const isRemoving = removingMilestoneKey === bucket.key;
		const milestoneEntity = allMilestoneEntities.find(
			(milestone) => milestoneKey(milestone.id) === milestoneKey(bucket.milestone ?? ""),
		);

		return (
			<div
				key={bucket.key}
				id={releaseCardId(bucket.key)}
				className={`rounded-lg border-2 transition-all duration-200 ${
					isDropTarget
						? "border-blue-400 dark:border-blue-500 bg-blue-50 dark:bg-blue-900/20 scale-[1.01]"
						: isDragging
						? "border-dashed border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800"
						: isPast
						? PAST_RELEASE_SURFACE
						: "border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800"
				}`}
				onDragOver={(e) => handleDragOver(e, bucket.key)}
				onDragLeave={handleDragLeave}
				onDrop={(e) => handleDrop(e, bucket.milestone)}
			>
				<div className="px-5 py-4">
					{/* Header row */}
					<div className="flex items-center justify-between gap-4">
						<div className="min-w-0">
							<div className="flex min-w-0 items-center gap-2">
								<h3 className="text-base font-semibold text-gray-900 dark:text-gray-100 truncate">{bucket.label}</h3>
								{isPast && <PastLabel />}
							</div>
							{milestoneEntity?.dueDate && (
								<p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
									Due: <StoredDate value={milestoneEntity.dueDate} dateFormat={dateFormat} />
								</p>
							)}
						</div>
						{isEmpty ? (
							<span className="text-sm text-gray-400 dark:text-gray-500">
								{isDragging ? "Drop here" : "No tasks"}
							</span>
						) : (
							<div className="flex items-center gap-3">
								<span className="text-sm text-gray-500 dark:text-gray-400">
									{bucket.total} task{bucket.total === 1 ? "" : "s"}
								</span>
								<ReleaseProgress value={progress} />
							</div>
						)}
					</div>

					{/* Status breakdown - only for non-empty */}
					{!isEmpty && (
						<div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
							{statuses.map((status) => {
								const count = bucket.statusCounts[status] ?? 0;
								if (count === 0) return null;
								return (
									<span key={status} className={`inline-flex items-center gap-1.5 ${getInlineStatusClass(status)}`}>
										<span className={`h-2 w-2 rounded-circle ${enumDotClass("status", status, statuses)}`} />
										{count} {status}
									</span>
								);
							})}
						</div>
					)}

					{/* Actions */}
					<div className="mt-4 flex items-center justify-between gap-3 border-t border-gray-100 dark:border-gray-700 pt-4">
						<div className="flex items-center gap-2">
							<Link
								to={`/?lane=milestone&milestone=${encodeURIComponent(bucket.milestone ?? "")}`}
								className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
							>
								<svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
									<path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 17V7m0 10a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2h2a2 2 0 012 2m0 10a2 2 0 002 2h2a2 2 0 002-2M9 7a2 2 0 012-2h2a2 2 0 012 2m0 10V7m0 10a2 2 0 002 2h2a2 2 0 002-2V7a2 2 0 00-2-2h-2a2 2 0 00-2 2" />
								</svg>
								Board
							</Link>
							<Link
								to={`/tasks?milestone=${encodeURIComponent(bucket.milestone ?? "")}`}
								className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
							>
								<svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
									<path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 10h16M4 14h16M4 18h16" />
								</svg>
								List
							</Link>
							<button
								type="button"
								onClick={() => openEditModal(bucket)}
								disabled={isArchiving || isSavingMilestone || isRemoving}
								className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors disabled:opacity-60"
							>
								<svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
									<path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z" />
								</svg>
								{isSavingMilestone ? "Saving..." : "Edit"}
							</button>
							<button
								type="button"
								onClick={() => openRemoveModal(bucket)}
								disabled={isArchiving || isSavingMilestone || isRemoving}
								className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-red-200 dark:border-red-800 text-red-600 dark:text-red-300 bg-red-50 dark:bg-red-900/20 hover:bg-red-100 dark:hover:bg-red-900/30 transition-colors disabled:opacity-60"
							>
								<svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
									<path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6M9 7h6m2 0H7m3 0V5a2 2 0 012-2h0a2 2 0 012 2v2" />
								</svg>
								{isRemoving ? "Removing..." : "Remove"}
							</button>
							<button
								type="button"
								onClick={() => handleArchiveMilestone(bucket)}
								disabled={isArchiving || isSavingMilestone || isRemoving}
								className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-900/20 hover:bg-amber-100 dark:hover:bg-amber-900/40 transition-colors disabled:opacity-60"
							>
								<svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
									<path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 8h14M5 8a2 2 0 110-4h14a2 2 0 110 4M5 8v10a2 2 0 002 2h10a2 2 0 002-2V8m-9 4h4" />
								</svg>
								{isArchiving ? "Archiving..." : "Archive"}
							</button>
						</div>
						<button
							type="button"
							aria-expanded={isExpanded}
							aria-controls={listId}
							onClick={() => setExpandedBuckets((c) => ({ ...c, [bucket.key]: !isExpanded }))}
							className="inline-flex items-center gap-1 text-xs font-medium text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 transition-colors"
						>
							{isExpanded ? "Hide" : "Show"} tasks
							<svg className={`w-4 h-4 transition-transform ${isExpanded ? "rotate-180" : ""}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
								<path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
							</svg>
						</button>
					</div>

					{/* Task list */}
					{isExpanded && !isEmpty && (
						<div id={listId} className="mt-4 rounded-md border border-gray-200 dark:border-gray-700 overflow-hidden">
							<div className="overflow-x-auto">
							{renderTaskTableHeader()}
							<div className="divide-y divide-gray-200 dark:divide-gray-700">
								{sortedTasks.slice(0, 10).map((task) => {
									return (
										<MilestoneTaskRow
											key={task.id}
											task={task}
											isDone={isTerminalStatus(task.status, statuses)}
											columns={columns}
											gridTemplateColumns={gridTemplateColumns}
											minWidth={taskTableMinWidth}
											dateFormat={dateFormat}
											statusColor={getStatusBadgeClass}
											priorityColor={getPriorityBadgeClass}
											onEditTask={onEditTask}
											onDragStart={handleDragStart}
											onDragEnd={handleDragEnd}
										/>
									);
								})}
							</div>
							</div>
							{sortedTasks.length > 10 && (
								<div className="px-3 py-2 text-xs text-gray-500 dark:text-gray-400 border-t border-gray-200 dark:border-gray-700">
									<Link to={`/tasks?milestone=${encodeURIComponent(bucket.milestone ?? "")}`} className="text-blue-600 dark:text-blue-400 hover:underline">
										View all {sortedTasks.length} tasks →
									</Link>
								</div>
							)}
						</div>
					)}
				</div>
			</div>
		);
	};

	// Render unassigned tasks section with table layout
	const renderUnassignedSection = () => {
		if (!unassignedBucket || (!isSearchActive && unassignedBucket.total === 0)) return null;

		const sortedActiveTasks = getSortedTasks(
			unassignedBucket.tasks.filter((task) => !isTerminalStatus(task.status, statuses)),
		);
		// Collapsed until opened, except while a search is looking for matches in it
		const isExpanded = expandedBuckets["__unassigned"] ?? isSearchActive;
		const displayTasks = showAllUnassigned ? sortedActiveTasks : sortedActiveTasks.slice(0, 12);
		const hasMore = sortedActiveTasks.length > 12;
		const hasActiveUnassignedTasks = sortedActiveTasks.length > 0;

		return (
			<div className="mb-8 rounded-lg border border-gray-300 dark:border-gray-600 bg-gray-50 dark:bg-gray-800/50 transition-colors duration-200">
				{/* The toggle stretches over the whole header, so a click anywhere on it opens or closes the list */}
				<div className="relative flex items-center justify-between gap-4 px-5 py-4">
					<div className="flex items-center gap-2">
						<svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
							<path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
						</svg>
						<h3 className="text-base font-semibold text-gray-900 dark:text-gray-100">
							Unassigned tasks
						</h3>
						<span className="text-sm text-gray-500 dark:text-gray-400">
							({sortedActiveTasks.length})
						</span>
					</div>
					<button
						type="button"
						aria-expanded={isExpanded}
						aria-controls="unassigned-tasks"
						onClick={() => setExpandedBuckets((c) => ({ ...c, "__unassigned": !isExpanded }))}
						className="inline-flex items-center gap-1 text-xs font-medium text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 after:absolute after:inset-0 after:content-['']"
					>
						{isExpanded ? "Collapse" : "Expand"}
						<svg className={`w-4 h-4 transition-transform ${isExpanded ? "rotate-180" : ""}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
							<path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
						</svg>
					</button>
				</div>

				{isExpanded && (
					<div id="unassigned-tasks" className="px-5 pb-4">
						{hasActiveUnassignedTasks ? (
							<>
								{/* Table */}
								<div className="rounded-md border border-gray-200 dark:border-gray-700 overflow-hidden bg-white dark:bg-gray-800">
									<div className="overflow-x-auto">
									{renderTaskTableHeader()}

									{/* Table rows */}
									<div className="divide-y divide-gray-200 dark:divide-gray-700">
										{displayTasks.map((task) => (
											<MilestoneTaskRow
												key={task.id}
												task={task}
												isDone={isTerminalStatus(task.status, statuses)}
												columns={columns}
												gridTemplateColumns={gridTemplateColumns}
												minWidth={taskTableMinWidth}
												dateFormat={dateFormat}
												statusColor={getStatusBadgeClass}
												priorityColor={getPriorityBadgeClass}
												onEditTask={onEditTask}
												onDragStart={handleDragStart}
												onDragEnd={handleDragEnd}
											/>
										))}
									</div>
									</div>

									{/* Footer with show more/less */}
									{hasMore && (
										<div className="px-3 py-2 text-xs border-t border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-700/30">
											<button
												type="button"
												onClick={() => setShowAllUnassigned(!showAllUnassigned)}
												className="text-blue-600 dark:text-blue-400 hover:underline"
											>
												{showAllUnassigned
													? "Show less ↑"
													: `Show all ${sortedActiveTasks.length} tasks ↓`}
											</button>
										</div>
									)}
								</div>

								{/* Hint */}
								<p className="mt-3 text-xs text-gray-400 dark:text-gray-500">
									Drag tasks to a {milestoneTerms.singularLower} below to assign them
								</p>
							</>
						) : (
							<p className="rounded-md border border-dashed border-gray-300 dark:border-gray-600 bg-white/70 dark:bg-gray-800/50 px-4 py-3 text-sm text-gray-500 dark:text-gray-400">
								{isSearchActive
									? "No matching unassigned tasks."
									: "No active unassigned tasks. Completed tasks are hidden."}
							</p>
						)}
					</div>
				)}
			</div>
		);
	};

	const hasSearchMatches = visibleBuckets.some((bucket) => bucket.total > 0);
	const showSearchNoMatchHint = isSearchActive && !hasSearchMatches;
	const noMilestones =
		!isSearchActive && releaseFilters.length === 0 && pastReleases.length + hiddenPastCount + upcomingReleases.length === 0;
	const canReassignRemovedMilestone = removeReassignOptions.length > 0;

	return (
		<div className="page-shell transition-colors duration-200">
			<TopBarFilters state={taskFilters} />
			{/* Header: the controls that stay come first, the calendar's own after them, and its month controls flush right */}
			<div className={`flex flex-wrap items-center gap-4 ${filters.length ? "mb-3" : "mb-6"}`}>
				<SegmentedControl
					aria-label={`${milestoneTerms.plural} view`}
					size="md"
					value={view}
					onChange={changeView}
					options={[
						{ value: "timeline", label: "Timeline" },
						{ value: "calendar", label: "Calendar" },
					]}
				/>
				<div className="relative w-full sm:w-[420px]">
					<span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-gray-400 dark:text-gray-500">
						<svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
							<path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
						</svg>
					</span>
					<label htmlFor="milestones-search" className="sr-only">
						Search {milestoneTerms.pluralLower}
					</label>
					<input
						id="milestones-search"
						type="text"
						value={searchQuery}
						onInput={(event) => setSearchQuery((event.target as HTMLInputElement).value)}
						placeholder="Search tasks"
						aria-label={`Search ${milestoneTerms.pluralLower}`}
						className="w-full pl-10 pr-10 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-gray-100 placeholder-gray-500 dark:placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-stone-500 dark:focus:ring-stone-400 focus:border-transparent transition-colors duration-200"
					/>
					{isSearchActive && (
						<button
							type="button"
							onClick={() => setSearchQuery("")}
							aria-label={`Clear ${milestoneTerms.singularLower} search`}
							className="absolute inset-y-0 right-0 flex items-center pr-3 text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-300"
						>
							<CloseIcon />
						</button>
					)}
				</div>
				{view === "calendar" && (
					<SegmentedControl
						aria-label="Calendar items"
						size="md"
						value={calendarItems}
						onChange={changeCalendarItems}
						options={[
							{ value: "releases", label: milestoneTerms.plural },
							{ value: "tasks", label: "Tasks" },
						]}
					/>
				)}
				<div className="ml-auto flex items-center gap-3">
					{success && (
						<span className="inline-flex items-center gap-1.5 text-sm text-green-600 dark:text-green-400">
							<svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
								<path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
							</svg>
							{success}
						</span>
					)}
					{error && (
						<span className="inline-flex items-center gap-1.5 text-sm text-red-600 dark:text-red-400">
							<svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
								<path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v4m0 4h.01M5.07 19h13.86a2 2 0 001.74-3L13.74 4a2 2 0 00-3.48 0L3.33 16a2 2 0 001.74 3z" />
							</svg>
							{error}
						</span>
					)}
					{view === "calendar" && <CalendarNav month={calendarMonth} onChange={setCalendarMonth} />}
				</div>
			</div>
			{filters.length > 0 && (
				<div className="mb-6">
					<FilterPills state={taskFilters} />
				</div>
			)}

			{/* Search no-match hint */}
			{showSearchNoMatchHint && (
				<div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-md border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-900/20 px-4 py-3">
					<p className="text-sm text-amber-800 dark:text-amber-200">
						No {milestoneTerms.pluralLower} or tasks match &quot;{searchQueryTrimmed}&quot;.
					</p>
					<button
						type="button"
						onClick={() => setSearchQuery("")}
						className="rounded-md border border-amber-300 dark:border-amber-700 px-3 py-1.5 text-xs font-medium text-amber-800 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/40 transition-colors"
					>
						Clear search
					</button>
				</div>
			)}

			{view === "calendar" ? (
				<ReleaseCalendar
					month={calendarMonth}
					items={calendarItems}
					releases={releases.map((bucket) => ({ bucket, dueDate: dueDateOf(bucket) }))}
					tasks={visibleBuckets.flatMap((bucket) => bucket.tasks)}
					statuses={statuses}
					onOpen={openInTimeline}
					onOpenTask={onEditTask}
				/>
			) : (
				<>
					{/* Unassigned tasks */}
					{renderUnassignedSection()}

					{/* Releases: earlier ones on request, then a Today line, then the upcoming ones, all in date order */}
					<div className="space-y-4">
						{!isSearchActive && (
							<EarlierReleasesControl
								hiddenCount={hiddenPastCount}
								shownCount={revealedPastCount}
								onShowMore={() => setShownPastCount((count) => count + PAST_RELEASES_STEP)}
								onHide={() => setShownPastCount(0)}
								terms={milestoneTerms}
							/>
						)}
						{pastReleases.map((bucket) => renderMilestoneCard(bucket, true))}
						{pastReleases.length > 0 && upcomingReleases.length > 0 && <TodayLine />}
						{upcomingReleases.map((bucket) => renderMilestoneCard(bucket, false))}
					</div>
				</>
			)}

			{/* Empty state */}
			{noMilestones && !unassignedBucket?.total && (
				<div className="flex flex-col items-center justify-center py-16 text-center">
					<svg className="w-12 h-12 text-gray-300 dark:text-gray-600 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
						<path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
					</svg>
					<p className="text-gray-500 dark:text-gray-400">No {milestoneTerms.pluralLower} yet. Create one to start organizing your tasks.</p>
				</div>
			)}

			{/* Add modal */}
			<Modal isOpen={showAddModal} onClose={closeAddModal} title={`Add ${milestoneTerms.singularLower}`} maxWidthClass="max-w-md">
				<form onSubmit={handleAddMilestone} className="space-y-4">
					<div className="space-y-2">
						<label className="text-sm font-medium text-gray-900 dark:text-gray-100">{milestoneTerms.singular} name</label>
						<input
							type="text"
							value={newMilestone}
							onChange={(e) => handleNewMilestoneChange(e.target.value)}
							placeholder="e.g. Release 1.0"
							autoFocus
							className="w-full rounded-md border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 px-3 py-2 text-sm text-gray-900 dark:text-gray-100 focus:border-transparent focus:outline-none focus:ring-2 focus:ring-blue-500"
						/>
						{error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}
					</div>
					<div className="space-y-2">
						<label htmlFor="new-milestone-due-date" className="text-sm font-medium text-gray-900 dark:text-gray-100">
							Due
						</label>
						<input
							id="new-milestone-due-date"
							type="date"
							value={newMilestoneDueDate}
							onChange={(event) => setNewMilestoneDueDate(event.target.value)}
							className="w-full rounded-md border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 px-3 py-2 text-sm text-gray-900 dark:text-gray-100 focus:border-transparent focus:outline-none focus:ring-2 focus:ring-blue-500"
						/>
					</div>
					<div className="flex justify-end gap-2">
						<button
							type="button"
							onClick={closeAddModal}
							className="px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-md text-sm font-medium text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
						>
							Cancel
						</button>
						<button
							type="submit"
							disabled={isSaving || !newMilestone.trim()}
							className="px-4 py-2 rounded-md text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 transition-colors"
						>
							{isSaving ? "Saving..." : "Create"}
						</button>
					</div>
				</form>
			</Modal>

			{/* Edit modal */}
			<Modal isOpen={editingBucket !== null} onClose={closeEditModal} title={`Edit ${milestoneTerms.singularLower}`} maxWidthClass="max-w-md">
				<form onSubmit={handleUpdateMilestone} className="space-y-4">
					<div className="space-y-2">
						<label htmlFor="edit-milestone-name" className="text-sm font-medium text-gray-900 dark:text-gray-100">
							{milestoneTerms.singular} name
						</label>
						<input
							id="edit-milestone-name"
							type="text"
							value={editMilestoneName}
							onInput={(event) => handleEditMilestoneNameChange((event.target as HTMLInputElement).value)}
							autoFocus
							className="w-full rounded-md border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 px-3 py-2 text-sm text-gray-900 dark:text-gray-100 focus:border-transparent focus:outline-none focus:ring-2 focus:ring-blue-500"
						/>
						<p className="text-xs text-gray-500 dark:text-gray-400">
							Renaming updates local tasks that reference this {milestoneTerms.singularLower}.
						</p>
						{modalError && <p className="text-xs text-red-600 dark:text-red-400">{modalError}</p>}
					</div>
					<div className="space-y-2">
						<label htmlFor="edit-milestone-due-date" className="text-sm font-medium text-gray-900 dark:text-gray-100">
							Due
						</label>
						<input
							id="edit-milestone-due-date"
							type="date"
							value={editMilestoneDueDate}
							onChange={(event) => setEditMilestoneDueDate(event.target.value)}
							className="w-full rounded-md border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 px-3 py-2 text-sm text-gray-900 dark:text-gray-100 focus:border-transparent focus:outline-none focus:ring-2 focus:ring-blue-500"
						/>
					</div>
					<div className="flex justify-end gap-2">
						<button
							type="button"
							onClick={closeEditModal}
							className="px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-md text-sm font-medium text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
						>
							Cancel
						</button>
						<button
							type="submit"
							disabled={savingMilestoneKey !== null || !editMilestoneName.trim()}
							className="px-4 py-2 rounded-md text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 transition-colors"
						>
							{savingMilestoneKey ? "Saving..." : "Save"}
						</button>
					</div>
				</form>
			</Modal>

			{/* Remove modal */}
			<Modal isOpen={removingBucket !== null} onClose={closeRemoveModal} title={`Remove ${milestoneTerms.singularLower}`} maxWidthClass="max-w-md">
				<div className="space-y-4">
					<p className="text-sm text-gray-600 dark:text-gray-300">
						Remove {milestoneTerms.singularLower} &quot;{removingBucket?.label ?? ""}&quot; and choose what happens to its tasks.
					</p>
					<div className="space-y-3">
						<label className="flex cursor-pointer items-start gap-3 rounded-md border border-gray-200 dark:border-gray-700 px-3 py-3 text-sm text-gray-700 dark:text-gray-200">
							<input
								type="radio"
								name="remove-milestone-task-handling"
								value="clear"
								checked={removeTaskHandling === "clear"}
								onChange={() => {
									setRemoveTaskHandling("clear");
									setModalError(null);
								}}
								className="mt-0.5"
							/>
							<span>
								<span className="block font-medium text-gray-900 dark:text-gray-100">Leave tasks unassigned</span>
								<span className="block text-xs text-gray-500 dark:text-gray-400">
									Clear this {milestoneTerms.singularLower} from matching local tasks.
								</span>
							</span>
						</label>
						<label className="flex cursor-pointer items-start gap-3 rounded-md border border-gray-200 dark:border-gray-700 px-3 py-3 text-sm text-gray-700 dark:text-gray-200">
							<input
								type="radio"
								name="remove-milestone-task-handling"
								value="reassign"
								checked={removeTaskHandling === "reassign"}
								disabled={!canReassignRemovedMilestone}
								onChange={() => {
									setRemoveTaskHandling("reassign");
									setModalError(null);
								}}
								className="mt-0.5"
							/>
							<span className="flex-1">
								<span className="block font-medium text-gray-900 dark:text-gray-100">Reassign tasks</span>
								<span className="block text-xs text-gray-500 dark:text-gray-400">
									Move matching local tasks to another {milestoneTerms.singularLower}.
								</span>
								<MilestonePicker
									label={milestoneTerms.singular}
									aria-label={`Reassign tasks to ${milestoneTerms.singularLower}`}
									value={removeReassignTo}
									onChange={(next) => {
										setRemoveReassignTo(next);
										setModalError(null);
									}}
									milestones={removeReassignOptions}
									tasks={tasks}
									disabled={removeTaskHandling !== "reassign" || !canReassignRemovedMilestone}
									className="mt-2 w-full"
								/>
							</span>
						</label>
					</div>
					{modalError && <p className="text-xs text-red-600 dark:text-red-400">{modalError}</p>}
					<div className="flex justify-end gap-2">
						<button
							type="button"
							onClick={closeRemoveModal}
							className="px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-md text-sm font-medium text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
						>
							Cancel
						</button>
						<button
							type="button"
							onClick={handleRemoveMilestone}
							disabled={removingMilestoneKey !== null || (removeTaskHandling === "reassign" && !removeReassignTo)}
							className="px-4 py-2 rounded-md text-sm font-medium text-white bg-red-600 hover:bg-red-700 disabled:opacity-60 transition-colors"
						>
							{removingMilestoneKey ? "Removing..." : `Remove ${milestoneTerms.singularLower}`}
						</button>
					</div>
				</div>
			</Modal>
		</div>
	);
};

export default MilestonesPage;
