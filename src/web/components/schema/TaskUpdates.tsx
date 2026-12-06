import { useEffect, useState } from "react";
import type { LogEntry, LogInput } from "../../../markdown/sections.ts";
import { useSchema } from "./SchemaProvider.tsx";
import LogEntryRow, { newestLogEntriesFirst } from "./LogEntryRow.tsx";

interface Props {
	entries: LogEntry[];
	onAppend?: (entry: LogInput) => void | Promise<void>;
	onDraftChange?: (hasDraft: boolean) => void;
	readOnly?: boolean;
	title?: string;
}

const localDate = () => {
	const today = new Date();
	return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
};

export default function TaskUpdates({ entries, onAppend, onDraftChange, readOnly, title = "Updates" }: Props) {
	const { schema } = useSchema();
	const [body, setBody] = useState("");
	const [date, setDate] = useState(localDate);
	const [author, setAuthor] = useState(() => schema.users.find((user) => user.default)?.handle ?? schema.users[0]?.handle ?? "");
	const [expanded, setExpanded] = useState(false);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState("");
	useEffect(() => {
		onDraftChange?.(Boolean(body.trim()));
	}, [body, onDraftChange, readOnly]);
	const ordered = newestLogEntriesFirst(entries.filter((entry) => !entry.auto));
	const post = async () => {
		if (!body.trim() || busy || !onAppend) return;
		setBusy(true);
		try {
			await onAppend({ body: body.trim(), date, author });
			setBody("");
			onDraftChange?.(false);
			setError("");
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : String(cause));
		} finally {
			setBusy(false);
		}
	};
	return <section aria-label={title} className="space-y-3">
		<h3 className="text-base font-semibold text-gray-900 dark:text-gray-100">{title}</h3>
		{!readOnly && onAppend ? <form onSubmit={(event) => { event.preventDefault(); void post(); }} className="flex flex-wrap items-center gap-2">
			<input aria-label="New update" placeholder="Add an update…" value={body} onChange={(event) => { setBody(event.target.value); onDraftChange?.(Boolean(event.target.value.trim())); }} className="h-9 min-w-48 flex-1 rounded-md border border-gray-300 bg-white px-3 text-sm text-gray-900 focus:ring-2 focus:ring-blue-500 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100" />
			<input aria-label="Update date" type="date" value={date} onChange={(event) => setDate(event.target.value)} className="h-9 rounded-md border border-gray-300 bg-white px-2 text-xs text-gray-900 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100" />
			<select aria-label="Update author" value={author} onChange={(event) => setAuthor(event.target.value)} className="h-9 rounded-md border border-gray-300 bg-white px-2 text-xs text-gray-900 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100">{schema.users.map((user) => <option key={user.handle} value={user.handle}>{user.name ?? user.handle}</option>)}</select>
			<button type="submit" disabled={!body.trim() || busy} className="h-9 rounded-md bg-blue-600 px-3 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50">{busy ? "Posting…" : "Post"}</button>
		</form> : null}
		{error ? <p role="alert" className="text-sm text-red-600">{error}</p> : null}
		{ordered[0] ? <div className="rounded-lg bg-gray-50 px-3 py-2 dark:bg-gray-700/40"><LogEntryRow entry={ordered[0]} /></div> : <p className="text-sm text-gray-500">No updates yet</p>}
		{ordered.length > 1 ? <><button type="button" onClick={() => setExpanded((value) => !value)} className="text-xs text-blue-700 hover:underline dark:text-blue-300">{expanded ? "Hide earlier updates" : `Show ${ordered.length - 1} earlier updates`}</button>{expanded ? <div className="space-y-3">{ordered.slice(1).map((entry, index) => <LogEntryRow key={`${entry.createdAt}-${index}`} entry={entry} />)}</div> : null}</> : null}
	</section>;
}
