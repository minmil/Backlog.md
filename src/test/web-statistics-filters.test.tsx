import { afterEach, expect, it } from "bun:test";
import { JSDOM } from "jsdom";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { getDefaultTaskSchema } from "../schema/default-schema.ts";
import Statistics from "../web/components/Statistics.tsx";
import { SchemaProvider } from "../web/components/schema/SchemaProvider.tsx";
import type { Task } from "../types/index.ts";
import { apiClient } from "../web/lib/api.ts";
import { FilterTopBar, filterControls as ui } from "./filter-controls-driver.tsx";

// The filters offer a person field only when a task names someone.
const TASKS = [{ id: "task-1", title: "One", status: "To Do", assignee: ["@alice"], labels: [], dependencies: [], createdDate: "2026-01-01" }] as Task[];
const originalFetchStatistics = apiClient.fetchStatistics;
const originalFetchSchema = apiClient.fetchSchema;
let root: Root | null = null;

afterEach(async () => {
	await act(async () => { root?.unmount(); });
	root = null;
	apiClient.fetchStatistics = originalFetchStatistics;
	apiClient.fetchSchema = originalFetchSchema;
});

it("refetches statistics for the chosen values and shows the pills and Reset without a count", async () => {
	const dom = new JSDOM("<!doctype html><html><body><div id='root'></div></body></html>", { url: "http://localhost/statistics" });
	globalThis.window = dom.window as unknown as Window & typeof globalThis;
	globalThis.document = dom.window.document;
	(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
	const schema = structuredClone(getDefaultTaskSchema());
	if (schema.fields.project) { schema.fields.project.hidden = false; schema.fields.project.label = "Client"; schema.fields.project.values = ["Alpha", "Beta"]; }
	schema.ui.task_filters = ["project", "assignee"];
	schema.users = [{ handle: "@alice", name: "Alice", default: true }];
	apiClient.fetchSchema = async () => schema;
	const requests: string[] = [];
	apiClient.fetchStatistics = async (filters = new URLSearchParams()) => {
		requests.push(filters.toString());
		return {
			statusCounts: { "To Do": 1 }, priorityCounts: {}, outcomeCounts: {}, noPriorityCount: 0,
			totalTasks: 1, completedTasks: 0, completionPercentage: 0, draftCount: 0,
			recentActivity: { created: [], updated: [] },
			projectHealth: { averageTaskAge: 0, staleTasks: [], blockedTasks: [] },
		};
	};
	const container = document.getElementById("root")!;
	root = createRoot(container);
	await act(async () => { root?.render(<BrowserRouter><SchemaProvider initialSchema={schema}><FilterTopBar><Statistics tasks={TASKS} /></FilterTopBar></SchemaProvider></BrowserRouter>); });
	expect(container.querySelector("[role='toolbar']")).toBeNull();
	await ui.open();
	expect(ui.fields()).toEqual(["Client", "Assignee"]);
	await ui.tick("Alpha");
	expect(requests.at(-1)).toBe("project=Alpha");
	await ui.condition("is not");
	expect(requests.at(-1)).toBe("not.project=Alpha");
	await ui.close();
	expect(ui.pills()).toEqual(["Client: not Alpha"]);
	expect(container.querySelector("[role='toolbar']")?.textContent).toBe("Reset filters");
	await ui.reset();
	expect(requests.at(-1)).toBe("");
	expect(ui.pills()).toEqual([]);
	expect(container.querySelector("[role='toolbar']")).toBeNull();
});
