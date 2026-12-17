import { afterEach, beforeEach, describe, expect, it, setSystemTime } from "bun:test";
import { JSDOM } from "jsdom";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import type { Milestone, Task } from "../types/index.ts";
import type { TaskFilterState } from "../web/hooks/useTaskFilters.ts";
import Board from "../web/components/Board.tsx";
import MilestonesPage from "../web/components/MilestonesPage.tsx";
import { calendarWeeks } from "../web/components/ReleaseCalendar.tsx";
import { isPastRelease, splitReleases } from "../web/components/ReleaseTimeline.tsx";
import { enumDotClass } from "../web/components/schema/EnumBadge.tsx";

// Every test runs on Thursday 17 December 2026, local time.
const TODAY = new Date(2026, 11, 17, 12);
const STATUSES = ["To Do", "In Progress", "Done"];

const milestone = (id: string, dueDate?: string): Milestone => ({ id, title: `Release ${dueDate ?? id}`, dueDate, description: "", rawContent: "" });
// In the order the milestone listing returns them: by due date, undated last.
const MILESTONES = [
	milestone("m-4", "2026-10-30"),
	milestone("m-1", "2026-11-13"),
	milestone("m-2", "2026-11-27"),
	milestone("m-3", "2026-12-11"),
	milestone("m-5", "2026-12-25"),
	milestone("m-6"),
];
const task = (id: string, release?: string, status = "To Do"): Task => ({
	id,
	title: `Task ${id}`,
	status,
	assignee: [],
	labels: [],
	dependencies: [],
	createdDate: "2026-01-01",
	milestone: release,
});
const TASKS = [task("T-1"), ...MILESTONES.map((release, index) => task(`T-${index + 2}`, release.id, index % 2 ? "Done" : "In Progress"))];

let root: Root | null = null;

const setupDom = (url = "http://localhost/") => {
	const dom = new JSDOM("<!doctype html><html><body><div id='root'></div></body></html>", { url });
	(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
	globalThis.window = dom.window as unknown as Window & typeof globalThis;
	globalThis.document = dom.window.document as unknown as Document;
	globalThis.navigator = dom.window.navigator as unknown as Navigator;
	globalThis.localStorage = dom.window.localStorage as unknown as Storage;
	window.HTMLElement.prototype.scrollIntoView = () => {};
	const container = document.getElementById("root") as HTMLElement;
	root = createRoot(container);
	return container;
};

const renderReleases = (
	path = "/milestones",
	options: { sameWindow?: boolean; tasks?: Task[]; onEditTask?: (task: Task) => void } = {},
) => {
	const container = options.sameWindow ? (document.getElementById("root") as HTMLElement) : setupDom();
	if (options.sameWindow) root = createRoot(container);
	act(() =>
		root?.render(
			<MemoryRouter initialEntries={[path]}>
				<MilestonesPage
					tasks={options.tasks ?? TASKS}
					statuses={STATUSES}
					milestoneEntities={MILESTONES}
					archivedMilestones={[]}
					onEditTask={options.onEditTask ?? (() => {})}
				/>
			</MemoryRouter>,
		),
	);
	return container;
};

const renderBoard = (milestoneFilter?: string[]) => {
	const container = setupDom("http://localhost/board");
	act(() =>
		root?.render(
			<Board
				onEditTask={() => {}}
				tasks={TASKS}
				statuses={STATUSES}
				isLoading={false}
				milestones={MILESTONES.map((release) => release.id)}
				availableLabels={[]}
				milestoneEntities={MILESTONES}
				archivedMilestones={[]}
				laneMode="milestone"
				onLaneChange={() => {}}
				taskFilters={
					milestoneFilter
						? ({
								keys: [],
								filters: [{ key: "milestone", not: false, values: milestoneFilter }],
								setFilters() {},
								setFilter() {},
								label: (key: string) => key,
								options: () => [],
								deadline: undefined,
								setDeadline() {},
							} satisfies TaskFilterState)
						: undefined
				}
			/>,
		),
	);
	return container;
};

const click = (element: Element | undefined) => {
	expect(element).toBeTruthy();
	act(() => {
		element?.dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
	});
};
const button = (container: HTMLElement, text: string | RegExp) =>
	Array.from(container.querySelectorAll("button")).find((candidate) =>
		typeof text === "string" ? candidate.textContent?.trim() === text : text.test(candidate.textContent ?? ""),
	);
const headings = (container: HTMLElement) =>
	Array.from(container.querySelectorAll("h3"))
		.map((heading) => heading.textContent?.trim() ?? "")
		.filter((text) => text.startsWith("Release"));
const pastLabels = (container: HTMLElement) =>
	Array.from(container.querySelectorAll("span")).filter((span) => span.textContent === "Past").length;

beforeEach(() => setSystemTime(TODAY));
afterEach(() => {
	act(() => root?.unmount());
	root = null;
	setSystemTime();
});

describe("release timeline rules", () => {
	it("makes a release past once its due date is before today, whatever its tasks say", () => {
		expect(isPastRelease("2026-12-16")).toBe(true);
		expect(isPastRelease("2026-12-17")).toBe(false);
		expect(isPastRelease("2026-12-18")).toBe(false);
		expect(isPastRelease(undefined)).toBe(false);
	});

	it("shows the most recent past releases first and keeps a picked one however few are asked for", () => {
		const dueDate = (release: Milestone) => release.dueDate;
		const ids = (releases: Milestone[]) => releases.map((release) => release.id);

		expect(splitReleases(MILESTONES, dueDate, 0)).toMatchObject({ hiddenCount: 4, past: [] });
		expect(ids(splitReleases(MILESTONES, dueDate, 0).upcoming)).toEqual(["m-5", "m-6"]);
		const three = splitReleases(MILESTONES, dueDate, 3);
		expect(ids(three.past)).toEqual(["m-1", "m-2", "m-3"]);
		expect(three.hiddenCount).toBe(1);
		expect(ids(splitReleases(MILESTONES, dueDate, 6).past)).toEqual(["m-4", "m-1", "m-2", "m-3"]);
		const picked = splitReleases(MILESTONES, dueDate, 0, { alwaysShown: (release) => release.id === "m-4" });
		expect(ids(picked.past)).toEqual(["m-4"]);
		expect(picked.hiddenCount).toBe(3);
		// The picked one was not revealed, so there is nothing for Hide to fold away.
		expect(picked.revealedCount).toBe(0);
		expect(splitReleases(MILESTONES, dueDate, 3).revealedCount).toBe(3);
	});

	it("lays the calendar out in Monday-first weeks across three months", () => {
		const weeks = calendarWeeks(2026, 11);
		expect(weeks[0]?.[0]?.toDateString()).toBe(new Date(2026, 10, 30).toDateString());
		expect(weeks.at(-1)?.at(-1)?.toDateString()).toBe(new Date(2027, 1, 28).toDateString());
		expect(weeks.every((week) => week.length === 7 && week[0]?.getDay() === 1)).toBe(true);
		expect(weeks).toHaveLength(13);
	});
});

describe("Releases page timeline", () => {
	it("starts with Unassigned collapsed and past releases folded away", () => {
		const container = renderReleases();
		expect(container.textContent).not.toContain("Task T-1");
		expect(button(container, "Expand")?.getAttribute("aria-expanded")).toBe("false");
		expect(headings(container)).toEqual(["Release 2026-12-25", "Release m-6"]);
		expect(pastLabels(container)).toBe(0);
		expect(container.textContent).not.toContain("Completed milestones");
	});

	it("brings past releases back three at a time above a Today line, and hides them again", () => {
		const container = renderReleases();
		click(button(container, "Show 3 earlier milestones"));
		expect(headings(container)).toEqual([
			"Release 2026-11-13",
			"Release 2026-11-27",
			"Release 2026-12-11",
			"Release 2026-12-25",
			"Release m-6",
		]);
		expect(pastLabels(container)).toBe(3);
		expect(container.querySelector('[role="separator"][aria-label="Today"]')).not.toBeNull();
		// A past release opens as a compact card, its tasks hidden.
		expect(container.textContent).not.toContain("Task T-5");

		click(button(container, "Show 1 earlier milestone"));
		expect(headings(container)[0]).toBe("Release 2026-10-30");
		expect(button(container, /Show \d earlier/)).toBeUndefined();

		click(button(container, "Hide earlier milestones"));
		expect(headings(container)).toEqual(["Release 2026-12-25", "Release m-6"]);
	});

	it("shows every past release a search matches", () => {
		const container = renderReleases();
		const input = container.querySelector("input[aria-label='Search milestones']") as HTMLInputElement;
		act(() => {
			const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")?.set;
			setter?.call(input, "T-2");
			input.dispatchEvent(new window.Event("input", { bubbles: true }));
		});
		expect(headings(container)).toContain("Release 2026-10-30");
		expect(button(container, /earlier/)).toBeUndefined();
	});
});

describe("Releases page filters", () => {
	it("narrows each release to the tasks that pass, and shows them as pills", () => {
		const container = renderReleases("/milestones?status=Done");
		expect(container.querySelector('[aria-label="Filters in use"]')?.textContent).toContain("Done");
		// T-1, the unassigned task, is To Do, so Unassigned has nothing left to show.
		expect(container.textContent).not.toContain("Unassigned tasks");
		expect(headings(container)).toEqual(["Release 2026-12-25", "Release m-6"]);
		const card = (title: string) =>
			Array.from(container.querySelectorAll("h3")).find((heading) => heading.textContent?.trim() === title)?.closest("[id^='release-']");
		expect(card("Release 2026-12-25")?.textContent).not.toContain("Task T-6");
		expect(card("Release m-6")?.textContent).toContain("Task T-7");
	});

	it("shows only the releases a release filter picks, past ones included", () => {
		const container = renderReleases("/milestones?milestone=m-1&milestone=m-5");
		expect(headings(container)).toEqual(["Release 2026-11-13", "Release 2026-12-25"]);
		expect(button(container, /earlier/)).toBeUndefined();
		expect(container.textContent).not.toContain("Unassigned tasks");

		act(() => root?.unmount());
		const without = renderReleases("/milestones?not.milestone=m-5");
		expect(headings(without)).toEqual(["Release m-6"]);
	});
});

describe("Releases page calendar", () => {
	it("switches views through the URL and remembers the last one", () => {
		const container = renderReleases();
		click(button(container, "Calendar"));
		expect(container.querySelector("[data-day]")).not.toBeNull();
		expect(window.localStorage.getItem("backlog.releases.view")).toBe("calendar");
		act(() => root?.unmount());
		const reopened = renderReleases("/milestones", { sameWindow: true });
		expect(reopened.querySelector("[data-day]")).not.toBeNull();
	});

	it("puts each release on its due date, marks past ones, and lists undated ones below", () => {
		const container = renderReleases("/milestones?view=calendar");
		expect(container.querySelector('[data-day="2026-12-25"]')?.textContent).toContain("Release 2026-12-25");
		expect(container.querySelector('[data-day="2026-12-11"]')?.textContent).toContain("Past");
		expect(container.querySelector('[data-day="2026-12-25"]')?.textContent).not.toContain("Past");
		expect(container.textContent).toContain("No due date");
		expect(container.textContent).toContain("Release m-6");
		expect(button(container, /Dec 2026 – Feb 2027/)).toBeTruthy();
		expect(container.querySelector('[aria-current="date"]')?.getAttribute("data-day")).toBe("2026-12-17");
	});

	it("halves the weekend columns and shades every other month", () => {
		const container = renderReleases("/milestones?view=calendar");
		const days = container.querySelector("[data-day]")?.parentElement as HTMLElement;
		const header = days.previousElementSibling as HTMLElement;
		for (const grid of [header, days]) expect(grid.style.gridTemplateColumns).toBe("repeat(5, minmax(0, 2fr)) repeat(2, minmax(0, 1fr))");
		const shaded = (day: string) => container.querySelector(`[data-day="${day}"]`)?.classList.contains("bg-gray-100");
		expect(["2026-11-30", "2026-12-02", "2027-01-05", "2027-02-02"].map(shaded)).toEqual([true, false, true, false]);
	});

	it("shows tasks on their own due dates, lists a full day on request, and opens a task", () => {
		const dueOn = (id: string, dueDate: string, release?: string) => ({ ...task(id, release), dueDate });
		const tasks = [
			...["D-1", "D-2", "D-3", "D-4"].map((id) => dueOn(id, "2026-12-16", "m-5")),
			dueOn("D-5", "2026-12-21"),
			task("D-6", "m-5"),
		];
		const opened: string[] = [];
		const container = renderReleases("/milestones?view=calendar", { tasks, onEditTask: (picked) => opened.push(picked.id) });
		click(button(container, "Tasks"));
		expect(window.localStorage.getItem("backlog.releases.calendar")).toBe("tasks");
		expect(container.querySelector('[data-day="2026-12-25"]')?.textContent).not.toContain("Release 2026-12-25");
		expect(container.querySelector('[data-day="2026-12-21"]')?.textContent).toContain("Task D-5");
		expect(container.textContent).not.toContain("Task D-6");
		// The dot carries the status colour the rest of the app gives it.
		const dot = container.querySelector('[data-day="2026-12-21"] button[title] > span[aria-hidden]');
		expect(dot?.className).toContain(enumDotClass("status", "To Do", STATUSES));

		const fullDay = container.querySelector('[data-day="2026-12-16"]') as HTMLElement;
		expect(fullDay.querySelectorAll("button[title]").length).toBe(2);
		click(button(fullDay, "+2 more"));
		const list = container.querySelector('[role="dialog"][aria-label="Wed, Dec 16"]') as HTMLElement;
		expect(Array.from(list.querySelectorAll("button[title]")).map((chip) => chip.textContent)).toEqual(
			["D-1", "D-2", "D-3", "D-4"].map((id) => expect.stringContaining(`Task ${id}`)),
		);
		click(list.querySelector('button[title^="D-4 "]') ?? undefined);
		expect(opened).toEqual(["D-4"]);
	});

	it("keeps the calendar's controls on the row of the view switch, and filters its tasks", () => {
		const tasks = [
			{ ...task("D-1", "m-5", "Done"), dueDate: "2026-12-16" },
			{ ...task("D-2", "m-5"), dueDate: "2026-12-16" },
		];
		const container = renderReleases("/milestones?view=calendar&calendar=tasks&status=Done", { tasks });
		const row = container.querySelector('[role="group"][aria-label$=" view"]')?.parentElement;
		expect(row?.querySelector('[aria-label="Calendar items"]')).toBeTruthy();
		expect(row?.querySelector('[aria-label="Previous month"]')).toBeTruthy();
		const day = container.querySelector('[data-day="2026-12-16"]')?.textContent;
		expect(day).toContain("Task D-1");
		expect(day).not.toContain("Task D-2");
	});

	it("moves by month, jumps to any month and year, and returns to today", () => {
		const container = renderReleases("/milestones?view=calendar");
		click(container.querySelector('[aria-label="Next month"]') ?? undefined);
		expect(button(container, /Jan 2027 – Mar 2027/)).toBeTruthy();
		click(button(container, /Jan 2027 – Mar 2027/));
		click(container.querySelector('[aria-label="Next year"]') ?? undefined);
		click(button(container, "Oct"));
		expect(button(container, /Oct 2028 – Dec 2028/)).toBeTruthy();
		click(button(container, "Today"));
		expect(button(container, /Dec 2026 – Feb 2027/)).toBeTruthy();
	});

	it("opens a past release from the calendar in the timeline, brought back and expanded", () => {
		const container = renderReleases("/milestones?view=calendar");
		click(container.querySelector('[data-day="2026-12-11"] button') ?? undefined);
		expect(container.querySelector("[data-day]")).toBeNull();
		expect(headings(container)).toContain("Release 2026-12-11");
		expect(container.textContent).toContain("Task T-5");
	});
});

describe("board grouped by release", () => {
	it("folds past release lanes away with the same control and Today line", () => {
		const container = renderBoard();
		expect(headings(container)).toEqual(["Release 2026-12-25", "Release m-6"]);
		click(button(container, "Show 3 earlier milestones"));
		expect(headings(container)).toEqual([
			"Release 2026-11-13",
			"Release 2026-11-27",
			"Release 2026-12-11",
			"Release 2026-12-25",
			"Release m-6",
		]);
		expect(pastLabels(container)).toBe(3);
		expect(container.querySelector('[role="separator"][aria-label="Today"]')).not.toBeNull();
		// Past lanes open as their header alone; one click opens them.
		expect(container.textContent).not.toContain("Task T-3");
		click(button(container, /Release 2026-11-13/));
		expect(container.textContent).toContain("Task T-3");
	});

	it("always shows a past release picked in the release filter", () => {
		const container = renderBoard(["m-4", "m-5"]);
		expect(headings(container)).toEqual(["Release 2026-10-30", "Release 2026-12-25"]);
		expect(pastLabels(container)).toBe(1);
		expect(button(container, /earlier/)).toBeUndefined();
		expect(container.querySelector('[role="separator"][aria-label="Today"]')).not.toBeNull();
	});
});
