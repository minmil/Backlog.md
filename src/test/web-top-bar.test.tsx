import { afterEach, describe, expect, it } from "bun:test";
import { JSDOM } from "jsdom";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { getDefaultTaskSchema } from "../schema/default-schema.ts";
import MilestonesPage from "../web/components/MilestonesPage.tsx";
import Navigation from "../web/components/Navigation.tsx";
import SideNavigation from "../web/components/SideNavigation.tsx";
import { SchemaProvider } from "../web/components/schema/SchemaProvider.tsx";
import { OfflineModeProvider } from "../web/contexts/OfflineModeContext.tsx";
import { ThemeProvider } from "../web/contexts/ThemeContext.tsx";

const releaseSchema = () => {
	const schema = structuredClone(getDefaultTaskSchema());
	schema.fields.milestone = { ...schema.fields.milestone!, label: "Release" };
	return schema;
};

const saveActions = { save: async () => "saved" as const, saveAs: async () => "saved" as const, canSaveDirectly: true };

let root: Root | null = null;
const originalEvent = globalThis.Event;
const originalCustomEvent = globalThis.CustomEvent;
afterEach(async () => {
	await act(async () => root?.unmount());
	root = null;
	globalThis.Event = originalEvent;
	globalThis.CustomEvent = originalCustomEvent;
});

function setupDom(storage: Record<string, string> = {}) {
	const dom = new JSDOM("<!doctype html><html><body><div id='root'></div></body></html>", { url: "http://localhost/" });
	(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
	globalThis.window = dom.window as unknown as Window & typeof globalThis;
	globalThis.document = dom.window.document;
	globalThis.navigator = dom.window.navigator as unknown as Navigator;
	globalThis.localStorage = dom.window.localStorage as unknown as Storage;
	globalThis.Event = dom.window.Event;
	globalThis.CustomEvent = dom.window.CustomEvent;
	// A saved theme keeps the theme provider from asking the browser for the system preference.
	for (const [key, value] of Object.entries({ "backlog-theme": "light", ...storage })) localStorage.setItem(key, value);
	return document.getElementById("root") as HTMLElement;
}

const sidebar = (
	<SideNavigation taskCount={0} docs={[]} decisions={[]} isLoading={false} onRetry={async () => {}} onRefreshData={async () => {}} />
);

describe("top bar", () => {
	it("names the page after the project, as the sidebar names it", () => {
		setupDom();
		const titles: Record<string, string> = {
			"/board": "Kanban Board",
			"/tasks/TASK-1": "All Tasks",
			"/milestones": "Releases",
			"/drafts": "Drafts",
			"/statistics": "Statistics",
			"/settings": "Settings",
			"/documentation/doc-1/runbook": "Documentation",
			"/decisions": "Decisions",
		};
		for (const [path, title] of Object.entries(titles)) {
			const html = renderToString(
				<MemoryRouter initialEntries={[path]}>
					<SchemaProvider initialSchema={releaseSchema()}>
						<Navigation projectName="Client Tracker" onNewTask={() => {}} onNewDraft={() => {}} />
					</SchemaProvider>
				</MemoryRouter>,
			);
			expect(html.match(/<h1[^>]*>([^<]*)<\/h1>/)?.[1]).toBe(title);
			expect(html).toContain(">Client Tracker</span>");
		}
	});

	it("opens every create flow from the New task button and its menu", async () => {
		const container = setupDom();
		const calls: string[] = [];
		const seen: { location?: ReturnType<typeof useLocation> } = {};
		function LocationProbe() {
			seen.location = useLocation();
			return null;
		}
		root = createRoot(container);
		await act(async () => {
			root?.render(
				<MemoryRouter initialEntries={["/board"]}>
					<SchemaProvider initialSchema={releaseSchema()}>
						<Navigation projectName="Client Tracker" onNewTask={() => calls.push("task")} onNewDraft={() => calls.push("draft")} />
						<LocationProbe />
						<Routes>
							<Route path="/board" element={<p>Board</p>} />
							<Route
								path="/milestones"
								element={<MilestonesPage tasks={[]} statuses={["To Do", "Done"]} milestoneEntities={[]} archivedMilestones={[]} onEditTask={() => {}} onRefreshData={async () => {}} />}
							/>
							<Route path="/documentation/:id" element={<p>Document</p>} />
						</Routes>
					</SchemaProvider>
				</MemoryRouter>,
			);
		});
		const nav = container.querySelector("nav") as HTMLElement;
		const newTask = Array.from(nav.querySelectorAll("button")).find((button) => button.textContent === "+ New task");
		await act(async () => newTask?.click());
		expect(calls).toEqual(["task"]);

		const pick = async (text: string) => {
			await act(async () => nav.querySelector<HTMLButtonElement>('button[aria-label="Create something else"]')?.click());
			const options = Array.from(document.querySelectorAll<HTMLButtonElement>('[role="option"]'));
			expect(options.map((option) => option.textContent)).toEqual(["Draft", "Release", "Document"]);
			await act(async () => options.find((option) => option.textContent === text)?.click());
		};
		await pick("Draft");
		expect(calls).toEqual(["task", "draft"]);

		await pick("Release");
		expect(seen.location?.pathname).toBe("/milestones");
		expect(document.querySelector('[role="dialog"]')?.textContent).toContain("Add release");
		// The request is consumed, so a reload or a step back does not open the dialog again.
		expect(seen.location?.state).toBeNull();

		await pick("Document");
		expect(seen.location?.pathname).toBe("/documentation/new");
	});

	it("keeps Save and Save As in the top bar of a snapshot, and offers no HTML export there", () => {
		setupDom();
		const page = (snapshot: boolean) => {
			const chrome = (
				<MemoryRouter initialEntries={["/board"]}>
					<ThemeProvider>
						<SchemaProvider initialSchema={getDefaultTaskSchema()}>
							{sidebar}
							<Navigation projectName="Project" onNewTask={() => {}} onNewDraft={() => {}} />
						</SchemaProvider>
					</ThemeProvider>
				</MemoryRouter>
			);
			return renderToString(snapshot ? <OfflineModeProvider saveActions={saveActions}>{chrome}</OfflineModeProvider> : chrome);
		};
		const live = page(false);
		expect(live).toContain('href="/api/export/html"');
		expect(live).not.toContain(">Save<");
		const snapshot = page(true);
		expect(snapshot).toContain(">Save</button>");
		expect(snapshot).toContain(">Save As</button>");
		expect(snapshot).not.toContain("/api/export/html");
		expect(snapshot).not.toContain("Export HTML");
	});
});

describe("sidebar foot", () => {
	it("puts Settings and the theme on one line, then Export HTML with the version", async () => {
		const container = setupDom();
		const originalFetch = globalThis.fetch;
		// Only the version answers; other requests stay pending so the given schema stands.
		globalThis.fetch = ((input: string | URL | Request) =>
			String(input).endsWith("/api/version") ? Promise.resolve(new Response(JSON.stringify({ version: "1.55.3-cf.7" }))) : new Promise(() => {})) as unknown as typeof fetch;
		try {
			root = createRoot(container);
			await act(async () => {
				root?.render(
					<MemoryRouter initialEntries={["/board"]}>
						<ThemeProvider>
							<SchemaProvider initialSchema={getDefaultTaskSchema()}>{sidebar}</SchemaProvider>
						</ThemeProvider>
					</MemoryRouter>,
				);
			});
			await act(async () => {});
		} finally {
			globalThis.fetch = originalFetch;
		}
		const settings = container.querySelector<HTMLAnchorElement>('a[href="/settings"]');
		expect(settings?.textContent).toBe("Settings");
		expect(settings?.parentElement?.querySelector('button[aria-label="Switch to dark mode"]')).toBeTruthy();
		const exportLink = container.querySelector<HTMLAnchorElement>('a[href="/api/export/html"]');
		expect(exportLink?.textContent).toBe("Export HTML");
		expect(exportLink?.querySelector("svg")).toBeTruthy();
		const versionLine = exportLink?.parentElement;
		expect(versionLine?.textContent).toBe("Export HTMLBacklog.md - v1.55.3-cf.7");
		expect(versionLine?.lastElementChild?.className).toContain("ml-auto");
		expect(settings?.parentElement?.nextElementSibling).toBe(versionLine ?? null);
	});

	it("shows Settings, the theme and Export HTML as icons with tooltips when collapsed", () => {
		setupDom({ sideNavCollapsed: "true" });
		const html = renderToString(
			<MemoryRouter initialEntries={["/board"]}>
				<ThemeProvider>
					<SchemaProvider initialSchema={getDefaultTaskSchema()}>{sidebar}</SchemaProvider>
				</ThemeProvider>
			</MemoryRouter>,
		);
		for (const tooltip of ["Settings", "Switch theme", "Export HTML"]) expect(html).toContain(`data-tooltip-content="${tooltip}"`);
		expect(html).not.toContain(">Export HTML<");
	});
});
