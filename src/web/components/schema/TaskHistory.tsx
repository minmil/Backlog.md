import type { LogEntry } from "../../../markdown/sections.ts";
import { newestLogEntriesFirst } from "./LogEntryRow.tsx";
import { sectionHeadingClass } from "../section-heading.ts";
import UserChip from "./UserChip.tsx";

export default function TaskHistory({ entries }: { entries: LogEntry[] }) {
	const ordered = newestLogEntriesFirst(entries);
	return <section aria-label="History" className="border-t border-gray-200 pt-4 dark:border-gray-700">
		<h3 className={`mb-2 ${sectionHeadingClass}`}>History</h3>
		{ordered.length ? <div className="space-y-1">{ordered.map((entry, index) => {
			const changes = entry.body.split("\n").filter(Boolean);
			const label = entry.event === "created" ? "Created" : changes.length === 1 && changes[0] === "Task updated" ? "Updated" : `${changes.length} ${changes.length === 1 ? "field" : "fields"}`;
			return <details key={`${entry.createdAt}-${index}`} className="group rounded-md py-1 text-xs text-gray-600 dark:text-gray-300">
				<summary className="flex cursor-pointer list-none items-center gap-2"><span aria-hidden="true" className="text-gray-400 group-open:rotate-90">▸</span><span className="min-w-0 flex-1">{entry.date} · {entry.author ? <UserChip handle={entry.author} /> : "System"}</span><span className="text-gray-500">{label}</span></summary>
				<div className="ml-4 mt-2 space-y-1 border-l border-gray-200 pl-3 dark:border-gray-600">{changes.map((change, changeIndex) => <div key={changeIndex}>{change}</div>)}</div>
			</details>;
		})}</div> : <p className="text-xs text-gray-500">No history yet</p>}
	</section>;
}
