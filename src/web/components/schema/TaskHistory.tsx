import type { LogEntry } from "../../../markdown/sections.ts";
import { newestLogEntriesFirst } from "./LogEntryRow.tsx";
import { sectionHeadingClass } from "../section-heading.ts";
import UserChip from "./UserChip.tsx";

export default function TaskHistory({ entries }: { entries: LogEntry[] }) {
	const ordered = newestLogEntriesFirst(entries);
	const groups: Array<[LogEntry, ...LogEntry[]]> = [];
	for (const entry of ordered) {
		const last = groups.at(-1);
		const first = last?.[0];
		if (last && first && entry.event === "updated" && first.event === "updated" && entry.author === first.author &&
			/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(entry.createdAt) &&
			entry.createdAt.slice(0, 16) === first.createdAt.slice(0, 16)) last.push(entry);
		else groups.push([entry]);
	}
	return <section aria-label="History" className="border-t border-gray-200 pt-4 dark:border-gray-700">
		<h3 className={`mb-2 ${sectionHeadingClass}`}>History</h3>
		{groups.length ? <div className="space-y-1">{groups.map((group, index) => {
			const entry = group[0];
			const changes = group.flatMap((item) => item.body.split("\n").filter(Boolean));
			const label = group.length > 1 ? `${group.length} changes` : entry.event === "created" ? "Created" : changes.length === 1 && changes[0] === "Task updated" ? "1 change" : `${changes.length} ${changes.length === 1 ? "field" : "fields"}`;
			return <details key={`${entry.createdAt}-${index}`} className="group rounded-md py-1 text-xs text-gray-600 dark:text-gray-300">
				<summary className="flex cursor-pointer list-none items-center gap-2"><span aria-hidden="true" className="text-gray-400 group-open:rotate-90">▸</span><span className="min-w-0 flex-1">{entry.date}{entry.author && entry.author !== "System" ? <> · <UserChip handle={entry.author} /></> : null}</span><span className="text-gray-500">{label}</span></summary>
				<div className="ml-4 mt-2 space-y-1 border-l border-gray-200 pl-3 dark:border-gray-600">{changes.map((change, changeIndex) => <div key={changeIndex}>{change}</div>)}</div>
			</details>;
		})}</div> : <p className="text-xs text-gray-500">No history yet</p>}
	</section>;
}
