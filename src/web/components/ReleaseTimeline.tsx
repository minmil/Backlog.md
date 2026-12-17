import { daysFromToday } from "../utils/date-display.ts";
import type { milestoneTerminology } from "../utils/milestone-terminology.ts";

/**
 * The pieces the Releases page and the board grouped by release share, so both read a release timeline the same way:
 * upcoming releases in date order, past ones folded away above them and brought back a few at a time.
 */

type Terms = ReturnType<typeof milestoneTerminology>;

/** How many more past releases each click of the earlier-releases control brings back. */
export const PAST_RELEASES_STEP = 3;

/** A release is past once its due date is before the viewer's local day, whatever state its tasks are in. An undated release never is. */
export function isPastRelease(dueDate: string | undefined, now: Date = new Date()): boolean {
	if (!dueDate) return false;
	const days = daysFromToday(dueDate, now);
	return days !== null && days < 0;
}

/**
 * Split releases, already in date order, into the past ones to show (the `shownPast` most recent), how many of those
 * the reveal brought back, how many past ones stay hidden, and the upcoming ones. `alwaysShown` keeps a past release
 * visible however few are asked for; it does not count as revealed, so hiding cannot fold it away.
 */
export function splitReleases<T>(
	releases: T[],
	dueDateOf: (release: T) => string | undefined,
	shownPast: number,
	options: { now?: Date; alwaysShown?: (release: T) => boolean } = {},
): { past: T[]; revealedCount: number; hiddenCount: number; upcoming: T[] } {
	const now = options.now ?? new Date();
	const allPast: T[] = [];
	const upcoming: T[] = [];
	for (const release of releases) (isPastRelease(dueDateOf(release), now) ? allPast : upcoming).push(release);
	const firstShown = Math.max(0, allPast.length - shownPast);
	const past = allPast.filter((release, index) => index >= firstShown || options.alwaysShown?.(release));
	return { past, revealedCount: allPast.length - firstShown, hiddenCount: allPast.length - past.length, upcoming };
}

/** The muted surface and dashed border that mark a past release, on its card or its lane. */
export const PAST_RELEASE_SURFACE = "border-dashed border-gray-300 dark:border-gray-600 bg-gray-100/70 dark:bg-gray-900/50";

export function PastLabel() {
	return (
		<span className="shrink-0 rounded-circle bg-gray-200 px-2 py-0.5 text-xs font-medium text-gray-600 dark:bg-gray-700 dark:text-gray-300">
			Past
		</span>
	);
}

/** Done share of a release as a short bar and a percentage, the same on every release card and lane header. */
export function ReleaseProgress({ value, barClassName = "w-20" }: { value: number; barClassName?: string }) {
	return (
		<div className="flex shrink-0 items-center gap-2">
			<div className={`h-1.5 overflow-hidden rounded-circle bg-gray-200 dark:bg-gray-700 ${barClassName}`}>
				<div className="h-full bg-emerald-500 transition-all duration-300" style={{ width: `${value}%` }} />
			</div>
			<span className="w-8 text-right text-xs font-medium text-gray-500 dark:text-gray-400">{value}%</span>
		</div>
	);
}

/** Brings past releases back a few at a time, oldest at the top, and folds them all away again. */
export function EarlierReleasesControl({
	hiddenCount,
	shownCount,
	onShowMore,
	onHide,
	terms,
}: {
	hiddenCount: number;
	shownCount: number;
	onShowMore: () => void;
	onHide: () => void;
	terms: Terms;
}) {
	if (hiddenCount === 0 && shownCount === 0) return null;
	const next = Math.min(PAST_RELEASES_STEP, hiddenCount);
	const buttonClass = "font-medium text-blue-600 hover:underline dark:text-blue-400";
	return (
		<div className="flex items-center justify-center gap-2 text-sm">
			{hiddenCount > 0 && (
				<button type="button" onClick={onShowMore} className={buttonClass}>
					Show {next} earlier {next === 1 ? terms.singularLower : terms.pluralLower}
				</button>
			)}
			{hiddenCount > 0 && shownCount > 0 && (
				<span aria-hidden="true" className="text-gray-400 dark:text-gray-500">
					·
				</span>
			)}
			{shownCount > 0 && (
				<button type="button" onClick={onHide} className={buttonClass}>
					Hide earlier {terms.pluralLower}
				</button>
			)}
		</div>
	);
}

/** Separates the past releases shown above it from the upcoming ones below. */
export function TodayLine() {
	return (
		<div role="separator" aria-label="Today" className="flex items-center gap-3 text-xs font-medium text-blue-600 dark:text-blue-400">
			<span className="h-px flex-1 bg-blue-300 dark:bg-blue-700" />
			Today
			<span className="h-px flex-1 bg-blue-300 dark:bg-blue-700" />
		</div>
	);
}
