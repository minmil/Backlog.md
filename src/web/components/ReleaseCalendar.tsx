import { type RefObject, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { MilestoneBucket, Task } from "../../types";
import { isTerminalStatus } from "../../utils/terminal-status.ts";
import { isPastRelease, PAST_RELEASE_SURFACE, ReleaseProgress } from "./ReleaseTimeline.tsx";
import SegmentedControl from "./SegmentedControl.tsx";
import { enumDotClass } from "./schema/EnumBadge.tsx";
import TaskDisplayTitle from "./schema/TaskDisplayTitle.tsx";

export interface CalendarRelease {
	bucket: MilestoneBucket;
	dueDate?: string;
}

/** What the calendar places on each day: releases on their due dates, or tasks on theirs. */
export type CalendarItems = "releases" | "tasks";

/** How many months one screen of the calendar covers. */
export const CALENDAR_MONTHS = 3;
/** Weekdays take two shares of the width and Saturday and Sunday one each. */
const COLUMNS = "repeat(5, minmax(0, 2fr)) repeat(2, minmax(0, 1fr))";
/** A day lists this many tasks; past that, one fewer and a link to the rest. */
const TASKS_PER_DAY = 3;
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** A local date as `yyyy-mm-dd`, the form due dates are stored in. */
function isoDay(date: Date): string {
	return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function groupByDay<T>(items: T[], dueDateOf: (item: T) => string | undefined): Map<string, T[]> {
	const byDay = new Map<string, T[]>();
	for (const item of items) {
		const day = dueDateOf(item)?.slice(0, 10);
		if (day) byDay.set(day, [...(byDay.get(day) ?? []), item]);
	}
	return byDay;
}

/** Calls `close` on Escape or on a press outside `ref` while `open`. */
function useDismiss(ref: RefObject<HTMLElement | null>, open: boolean, close: () => void) {
	useEffect(() => {
		if (!open) return;
		const onEvent = (event: MouseEvent | KeyboardEvent) => {
			if (event instanceof KeyboardEvent ? event.key === "Escape" : !ref.current?.contains(event.target as Node)) close();
		};
		document.addEventListener("mousedown", onEvent);
		document.addEventListener("keydown", onEvent);
		return () => {
			document.removeEventListener("mousedown", onEvent);
			document.removeEventListener("keydown", onEvent);
		};
	}, [ref, open, close]);
}

/**
 * The days on screen, as Monday-first weeks: from the week holding the 1st of the given month to the week holding the
 * last day of the third month. Weeks run on across month ends, so no week is split between two months.
 */
export function calendarWeeks(year: number, month: number): Date[][] {
	const day = new Date(year, month, 1);
	day.setDate(day.getDate() - ((day.getDay() + 6) % 7));
	const last = new Date(year, month + CALENDAR_MONTHS, 0);
	const weeks: Date[][] = [];
	while (day <= last) {
		const week: Date[] = [];
		for (let index = 0; index < 7; index++) {
			week.push(new Date(day));
			day.setDate(day.getDate() + 1);
		}
		weeks.push(week);
	}
	return weeks;
}

function ReleaseChip({
	release,
	statuses,
	onOpen,
}: {
	release: CalendarRelease;
	statuses: string[];
	onOpen: (bucket: MilestoneBucket) => void;
}) {
	const { bucket } = release;
	const past = isPastRelease(release.dueDate);
	const progress = bucket.total > 0 ? Math.round((bucket.doneCount / bucket.total) * 100) : 0;
	return (
		<button
			type="button"
			onClick={() => onOpen(bucket)}
			title={bucket.label}
			className={`mt-1 block w-full min-w-0 rounded-md border px-2 py-1 text-left text-xs transition-colors hover:border-blue-400 dark:hover:border-blue-500 ${
				past ? PAST_RELEASE_SURFACE : "border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-800"
			}`}
		>
			<span className="block truncate font-semibold text-gray-900 dark:text-gray-100">{bucket.label}</span>
			{past && <span className="sr-only">Past</span>}
			<span className="mt-0.5 flex items-center justify-between gap-2 text-gray-500 dark:text-gray-400">
				<span className="truncate">
					{bucket.total} task{bucket.total === 1 ? "" : "s"}
				</span>
				<ReleaseProgress value={progress} barClassName="w-10" />
			</span>
			{bucket.total > 0 && (
				<span className="mt-0.5 flex flex-wrap gap-x-2 gap-y-0.5">
					{statuses.map((status) => {
						const count = bucket.statusCounts[status] ?? 0;
						if (count === 0) return null;
						return (
							<span key={status} title={status} className="inline-flex items-center gap-1 text-gray-600 dark:text-gray-300">
								<span aria-hidden="true" className={`h-1.5 w-1.5 rounded-circle ${enumDotClass("status", status, statuses)}`} />
								{count}
								<span className="sr-only">{status}</span>
							</span>
						);
					})}
				</span>
			)}
		</button>
	);
}

function TaskChip({
	task,
	statuses,
	onOpen,
}: {
	task: Task;
	statuses: string[];
	onOpen: (task: Task) => void;
}) {
	const done = isTerminalStatus(task.status, statuses);
	return (
		<button
			type="button"
			onClick={() => onOpen(task)}
			title={`${task.id} ${task.title}`}
			className="mt-0.5 flex w-full min-w-0 items-center gap-1.5 rounded border border-gray-200 bg-white px-1.5 py-0.5 text-left text-xs transition-colors hover:border-blue-400 dark:border-gray-700 dark:bg-gray-800 dark:hover:border-blue-500"
		>
			<span aria-hidden="true" className={`h-1.5 w-1.5 shrink-0 rounded-circle ${enumDotClass("status", task.status, statuses)}`} />
			<span className={`shrink-0 font-mono text-gray-500 dark:text-gray-400 ${done ? "opacity-60" : ""}`}>{task.id}</span>
			<span className={`truncate ${done ? "text-gray-500 line-through opacity-60" : "text-gray-900 dark:text-gray-100"}`}>
				<TaskDisplayTitle task={task} />
			</span>
			<span className="sr-only">{task.status}</span>
		</button>
	);
}

/** Releases, or their tasks, each on its due date, three months to a screen. */
export default function ReleaseCalendar({
	items,
	onItemsChange,
	releasesLabel,
	releases,
	tasks,
	statuses,
	onOpen,
	onOpenTask,
}: {
	items: CalendarItems;
	onItemsChange: (items: CalendarItems) => void;
	releasesLabel: string;
	releases: CalendarRelease[];
	tasks: Task[];
	statuses: string[];
	onOpen: (bucket: MilestoneBucket) => void;
	onOpenTask: (task: Task) => void;
}) {
	const today = isoDay(new Date());
	const [shown, setShown] = useState(() => ({ year: new Date().getFullYear(), month: new Date().getMonth() }));
	const [pickerYear, setPickerYear] = useState<number | null>(null);
	const [openDay, setOpenDay] = useState<string | null>(null);
	const pickerRef = useRef<HTMLDivElement | null>(null);
	const dayRef = useRef<HTMLDivElement | null>(null);
	useDismiss(pickerRef, pickerYear !== null, useCallback(() => setPickerYear(null), []));
	useDismiss(dayRef, openDay !== null, useCallback(() => setOpenDay(null), []));
	const weeks = useMemo(() => calendarWeeks(shown.year, shown.month), [shown]);
	const days = weeks.flat();
	const releasesByDay = useMemo(() => groupByDay(releases, (release) => release.dueDate), [releases]);
	const tasksByDay = useMemo(() => groupByDay(tasks, (task) => task.dueDate), [tasks]);
	const undated = releases.filter((release) => !release.dueDate);

	const move = (months: number) =>
		setShown(({ year, month }) => {
			const first = new Date(year, month + months, 1);
			return { year: first.getFullYear(), month: first.getMonth() };
		});
	const lastMonth = new Date(shown.year, shown.month + CALENDAR_MONTHS - 1, 1);
	const rangeLabel = `${MONTHS[shown.month]} ${shown.year} – ${MONTHS[lastMonth.getMonth()]} ${lastMonth.getFullYear()}`;
	const rangeStart = new Date(shown.year, shown.month, 1);
	const rangeEnd = new Date(shown.year, shown.month + CALENDAR_MONTHS, 0);
	const navButton =
		"inline-flex h-8 items-center justify-center rounded-md border border-gray-300 bg-white px-2.5 text-sm text-gray-700 transition-colors hover:bg-gray-50 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700";

	return (
		<div>
			<div className="mb-3 flex flex-wrap items-center justify-between gap-2">
				<SegmentedControl
					aria-label="Calendar items"
					size="md"
					value={items}
					onChange={onItemsChange}
					options={[
						{ value: "releases", label: releasesLabel },
						{ value: "tasks", label: "Tasks" },
					]}
				/>
				<div className="flex flex-wrap items-center gap-2">
					<button type="button" className={navButton} onClick={() => move(-1)} aria-label="Previous month">
						<svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
							<path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
						</svg>
					</button>
					<button
						type="button"
						className={navButton}
						onClick={() => setShown({ year: new Date().getFullYear(), month: new Date().getMonth() })}
					>
						Today
					</button>
					<button type="button" className={navButton} onClick={() => move(1)} aria-label="Next month">
						<svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
							<path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
						</svg>
					</button>
					<div ref={pickerRef} className="relative">
						<button
							type="button"
							className={`${navButton} gap-1.5 font-medium`}
							aria-expanded={pickerYear !== null}
							aria-haspopup="dialog"
							onClick={() => setPickerYear((year) => (year === null ? shown.year : null))}
						>
							{rangeLabel}
							<svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
								<path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
							</svg>
						</button>
						{pickerYear !== null && (
							<div
								role="dialog"
								aria-label="Go to month"
								className="absolute right-0 z-20 mt-2 w-64 rounded-lg border border-gray-200 bg-white p-3 shadow-lg dark:border-gray-700 dark:bg-gray-800"
							>
								<div className="mb-2 flex items-center justify-between">
									<button type="button" className={navButton} onClick={() => setPickerYear(pickerYear - 1)} aria-label="Previous year">
										<svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
											<path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
										</svg>
									</button>
									<span className="text-sm font-semibold text-gray-900 dark:text-gray-100">{pickerYear}</span>
									<button type="button" className={navButton} onClick={() => setPickerYear(pickerYear + 1)} aria-label="Next year">
										<svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
											<path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
										</svg>
									</button>
								</div>
								<div className="grid grid-cols-4 gap-1">
									{MONTHS.map((name, month) => {
										const current = pickerYear === shown.year && month === shown.month;
										return (
											<button
												key={name}
												type="button"
												aria-pressed={current}
												onClick={() => {
													setShown({ year: pickerYear, month });
													setPickerYear(null);
												}}
												className={`rounded-md px-2 py-1.5 text-sm transition-colors ${
													current
														? "bg-blue-600 font-medium text-white"
														: "text-gray-700 hover:bg-gray-100 dark:text-gray-200 dark:hover:bg-gray-700"
												}`}
											>
												{name}
											</button>
										);
									})}
								</div>
							</div>
						)}
					</div>
				</div>
			</div>

			{/* Every week is the same height, tall enough for the fullest day; weekends are half as wide. */}
			<div className="rounded-lg border border-gray-200 dark:border-gray-700">
				<div className="grid rounded-t-lg border-b border-gray-200 bg-gray-50 dark:border-gray-700 dark:bg-gray-800/60" style={{ gridTemplateColumns: COLUMNS }}>
					{WEEKDAYS.map((name, column) => (
						<div
							key={name}
							className={`px-2 py-1 text-xs font-medium text-gray-500 dark:text-gray-400 ${column > 0 ? "border-l border-gray-200 dark:border-gray-700" : ""}`}
						>
							{name}
						</div>
					))}
				</div>
				<div className="grid" style={{ gridTemplateColumns: COLUMNS, gridAutoRows: "minmax(6.25rem, 1fr)" }}>
					{days.map((day, index) => {
						const iso = isoDay(day);
						const column = index % 7;
						const isToday = iso === today;
						const inRange = day >= rangeStart && day <= rangeEnd;
						const shadedMonth = (day.getFullYear() * 12 + day.getMonth()) % 2 === 0;
						const dayTasks = items === "tasks" ? (tasksByDay.get(iso) ?? []) : [];
						const listedTasks = dayTasks.length > TASKS_PER_DAY ? dayTasks.slice(0, TASKS_PER_DAY - 1) : dayTasks;
						const dayLabel = `${WEEKDAYS[column]}, ${MONTHS[day.getMonth()]} ${day.getDate()}`;
						return (
							<div
								key={iso}
								data-day={iso}
								aria-current={isToday ? "date" : undefined}
								className={`relative min-w-0 p-1 ${column > 0 ? "border-l" : ""} ${index >= 7 ? "border-t" : ""} border-gray-200 dark:border-gray-700 ${
									index === days.length - 7 ? "rounded-bl-lg" : index === days.length - 1 ? "rounded-br-lg" : ""
								} ${
									isToday
										? "bg-blue-100 dark:bg-blue-900/40"
										: shadedMonth
											? "bg-gray-100 dark:bg-gray-800/80"
											: "bg-white dark:bg-gray-900/20"
								}`}
							>
								<div className={`px-1 text-xs ${inRange ? "text-gray-500 dark:text-gray-400" : "text-gray-400 dark:text-gray-600"}`}>
									{isToday ? (
										<span className="inline-flex min-w-5 items-center justify-center rounded-circle bg-blue-600 px-1 font-medium text-white">
											{day.getDate()}
										</span>
									) : day.getDate() === 1 ? (
										<span className="font-semibold text-gray-900 dark:text-gray-100">
											{MONTHS[day.getMonth()]} 1
										</span>
									) : (
										day.getDate()
									)}
								</div>
								{items === "releases" &&
									(releasesByDay.get(iso) ?? []).map((release) => (
										<ReleaseChip key={release.bucket.key} release={release} statuses={statuses} onOpen={onOpen} />
									))}
								{listedTasks.map((task) => (
									<TaskChip key={task.id} task={task} statuses={statuses} onOpen={onOpenTask} />
								))}
								{listedTasks.length < dayTasks.length && (
									<button
										type="button"
										onClick={() => setOpenDay(iso)}
										aria-haspopup="dialog"
										className="mt-0.5 w-full rounded px-1.5 text-left text-xs font-medium text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-800"
									>
										+{dayTasks.length - listedTasks.length} more
									</button>
								)}
								{openDay === iso && (
									<div
										ref={dayRef}
										role="dialog"
										aria-label={dayLabel}
										className={`absolute top-0 z-20 w-[max(100%,16rem)] rounded-lg border border-gray-200 bg-white p-2 shadow-lg dark:border-gray-700 dark:bg-gray-800 ${
											column >= 5 ? "right-0" : "left-0"
										}`}
									>
										<div className="px-1 text-xs font-medium text-gray-700 dark:text-gray-200">{dayLabel}</div>
										{dayTasks.map((task) => (
											<TaskChip key={task.id} task={task} statuses={statuses} onOpen={onOpenTask} />
										))}
									</div>
								)}
							</div>
						);
					})}
				</div>
			</div>

			{items === "releases" && undated.length > 0 && (
				<div className="mt-6">
					<h3 className="text-sm font-semibold text-gray-700 dark:text-gray-300">No due date</h3>
					<div className="mt-1 grid gap-2" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(12rem, 1fr))" }}>
						{undated.map((release) => (
							<ReleaseChip key={release.bucket.key} release={release} statuses={statuses} onOpen={onOpen} />
						))}
					</div>
				</div>
			)}
		</div>
	);
}
