import { expect, test } from "bun:test";
import { JSDOM } from "jsdom";
import type { HtmlSnapshot } from "../export/html-snapshot.ts";
import { renderHtmlSnapshot } from "../export/html-snapshot-render.ts";
import { getDefaultTaskSchema } from "../schema/default-schema.ts";
import { SnapshotBackend } from "../web/snapshot-backend.ts";

const snapshot: HtmlSnapshot = {
	formatVersion: 2,
	generatedAt: "2026-12-08T00:00:00Z",
	projectName: "Review",
	taskCount: 1,
	archivedTaskCount: 0,
	schema: getDefaultTaskSchema(),
	tasks: [
		{
			id: "TASK-1",
			title: "Original",
			status: "To Do",
			assignee: [],
			labels: [],
			dependencies: [],
			createdDate: "2026-12-08",
		},
	],
	archivedTasks: [],
};

function fakeFile(initial: string) {
	let content = initial;
	let writes = 0;
	let aborts = 0;
	let failWrite = false;
	const handle = {
		name: "review.html",
		async getFile() {
			return { text: async () => content };
		},
		async createWritable() {
			let pending = content;
			return {
				async write(value: string) {
					if (failWrite) throw new Error("Disk write failed");
					pending = value;
				},
				async close() {
					content = pending;
					writes++;
				},
				async abort() {
					aborts++;
				},
			};
		},
	} as unknown as FileSystemFileHandle;
	return {
		handle,
		get content() {
			return content;
		},
		set content(value: string) {
			content = value;
		},
		get writes() {
			return writes;
		},
		get aborts() {
			return aborts;
		},
		set failWrite(value: boolean) {
			failWrite = value;
		},
	};
}

async function inViewer(run: (viewer: Window, html: string) => Promise<void>) {
	const html = renderHtmlSnapshot(snapshot, "window.viewerLoaded = true;", "body { color: black; }");
	const dom = new JSDOM(html, { url: "file:///review.html" });
	const previousWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
	const previousDocument = Object.getOwnPropertyDescriptor(globalThis, "document");
	Object.defineProperty(globalThis, "window", { configurable: true, value: dom.window });
	Object.defineProperty(globalThis, "document", { configurable: true, value: dom.window.document });
	try {
		await run(dom.window as unknown as Window, html);
	} finally {
		if (previousWindow) Object.defineProperty(globalThis, "window", previousWindow);
		else Reflect.deleteProperty(globalThis, "window");
		if (previousDocument) Object.defineProperty(globalThis, "document", previousDocument);
		else Reflect.deleteProperty(globalThis, "document");
		dom.window.close();
	}
}

test("Save reuses its selected file and preserves proposed edits", async () => {
	await inViewer(async (viewer, html) => {
		const file = fakeFile(html);
		let picks = 0;
		let suggestedName = "";
		Object.assign(viewer, {
			showSaveFilePicker: async (options: { suggestedName: string }) => {
				picks++;
				suggestedName = options.suggestedName;
				return file.handle;
			},
		});
		const backend = new SnapshotBackend(snapshot);
		await backend.fetch("/api/tasks/TASK-1", {
			method: "PATCH",
			body: JSON.stringify({ fields: { title: "Reviewed" } }),
		});
		expect(await backend.save()).toBe("saved");
		expect(picks).toBe(1);
		expect(suggestedName).toBe("review.html");
		expect(file.writes).toBe(1);
		const saved = new JSDOM(file.content);
		const data = JSON.parse(saved.window.document.querySelector("#backlog-snapshot")?.textContent ?? "{}");
		expect(data.tasks[0].title).toBe("Original");
		expect(data.proposedEdits["TASK-1"].task.title).toBe("Reviewed");
		saved.window.close();
		expect(await backend.save()).toBe("saved");
		expect(picks).toBe(1);
		expect(file.writes).toBe(2);
		file.content = "";
		await expect(backend.save()).rejects.toThrow("changed since you opened");
		expect(file.writes).toBe(2);
	});
});

test("Save refuses a changed file, while Save As selects a new target", async () => {
	await inViewer(async (viewer, html) => {
		const original = fakeFile(html);
		const revised = fakeFile("");
		const targets = [original.handle, revised.handle];
		const names: string[] = [];
		Object.assign(viewer, {
			showSaveFilePicker: async (options: { suggestedName: string }) => {
				names.push(options.suggestedName);
				return targets.shift();
			},
		});
		const backend = new SnapshotBackend(snapshot);
		original.content = "Changed by another reviewer";
		await expect(backend.save()).rejects.toThrow("changed since you opened");
		expect(original.writes).toBe(0);
		expect(await backend.saveAs()).toBe("saved");
		expect(names).toEqual(["review.html", "backlog-reviewed.html"]);
		expect(revised.writes).toBe(1);
		expect(await backend.save()).toBe("saved");
		expect(revised.writes).toBe(2);
	});
});

test("cancelled picker and failed write leave edits available for retry", async () => {
	await inViewer(async (viewer, html) => {
		const file = fakeFile(html);
		const backend = new SnapshotBackend(snapshot);
		Object.assign(viewer, {
			showSaveFilePicker: async () => {
				throw new DOMException("Cancelled", "AbortError");
			},
		});
		expect(await backend.save()).toBe("cancelled");
		Object.assign(viewer, { showSaveFilePicker: async () => file.handle });
		file.failWrite = true;
		await expect(backend.save()).rejects.toThrow("Disk write failed");
		expect(file.aborts).toBe(1);
		expect(file.content).toBe(html);
		file.failWrite = false;
		expect(await backend.save()).toBe("saved");
	});
});
