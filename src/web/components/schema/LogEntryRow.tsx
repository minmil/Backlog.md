import type { LogEntry } from "../../../markdown/sections.ts";
import { useTheme } from "../../contexts/ThemeContext.tsx";
import MermaidMarkdown from "../MermaidMarkdown.tsx";
import UserChip from "./UserChip.tsx";

export const logRowGridClass = "grid grid-cols-[6rem_minmax(0,1fr)] sm:grid-cols-[7rem_minmax(0,1fr)]";

export function newestLogEntriesFirst(entries: LogEntry[]): LogEntry[] {
	return entries
		.map((entry, index) => ({ entry, index }))
		.sort((left, right) =>
			right.entry.date.localeCompare(left.entry.date) ||
			right.entry.createdAt.localeCompare(left.entry.createdAt) ||
			right.index - left.index,
		)
		.map(({ entry }) => entry);
}

export default function LogEntryRow({ entry, preview = false }: { entry: LogEntry; preview?: boolean }) {
	const { theme } = useTheme();
	return <div className={logRowGridClass}>
		<div className="min-w-0 py-2 pr-3 text-right text-xs leading-5 text-gray-500 dark:text-gray-400">
			<div>{entry.date}</div>
			{entry.author ? <div className="mt-0.5"><UserChip title={entry.author}>{entry.author}</UserChip></div> : null}
		</div>
		<div className="min-w-0 border-l border-gray-300 py-2 pl-4 text-sm text-gray-900 dark:border-gray-600 dark:text-gray-100">
			<div className={`prose prose-sm !max-w-none wmde-markdown [&_p]:my-0 [&_ul]:my-0 [&_ol]:my-0 ${preview ? "line-clamp-2" : ""}`} data-color-mode={theme}><MermaidMarkdown source={entry.body} /></div>
		</div>
	</div>;
}
