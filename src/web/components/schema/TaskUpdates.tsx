import { useEffect, useRef, useState } from "react";
import type { LogEntry, LogInput } from "../../../markdown/sections.ts";
import { useTheme } from "../../contexts/ThemeContext.tsx";
import MermaidMarkdown from "../MermaidMarkdown.tsx";
import { useSchema } from "./SchemaProvider.tsx";
import { newestLogEntriesFirst } from "./LogEntryRow.tsx";
import { sectionHeadingClass } from "../section-heading.ts";
import UserChip from "./UserChip.tsx";

interface Props {
	entries: LogEntry[];
	onAppend?: (entry: LogInput) => void | Promise<void>;
	onDraftChange?: (hasDraft: boolean) => void;
	readOnly?: boolean;
	title?: string;
}

/** Earlier updates are revealed a page at a time, newest first, so a long record never floods the modal. */
const EARLIER_PAGE = 5;

const localDate = () => {
	const today = new Date();
	return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
};

const GHOST_CLASS = "inline-flex h-[30px] items-center rounded-md px-2.5 text-xs text-gray-500 hover:bg-gray-100 hover:text-gray-900 dark:text-gray-400 dark:hover:bg-white/5 dark:hover:text-gray-100";

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

function UpdateMeta({ entry, latest = false }: { entry: LogEntry; latest?: boolean }) {
	return <div className="text-xs text-gray-500 dark:text-gray-400">
		{latest ? <><span className="font-semibold tracking-wider text-blue-600 dark:text-blue-300">LATEST</span><span aria-hidden="true"> · </span></> : null}
		<time dateTime={entry.date}>{entry.date}</time>
		{entry.author ? <><span aria-hidden="true"> · </span><UserChip>{entry.author}</UserChip></> : null}
	</div>;
}

function UpdateBody({ entry }: { entry: LogEntry }) {
	const { theme } = useTheme();
	return <div className="prose prose-sm !max-w-none wmde-markdown text-sm leading-relaxed text-gray-900 dark:text-gray-100 [&_ol]:my-0 [&_p]:my-0 [&_ul]:my-0" data-color-mode={theme}><MermaidMarkdown source={entry.body} /></div>;
}

export default function TaskUpdates({ entries, onAppend, onDraftChange, readOnly, title = "Updates" }: Props) {
	const { schema } = useSchema();
	const [body, setBody] = useState("");
	const [date, setDate] = useState(localDate);
	const [author, setAuthor] = useState(() => schema.users.find((user) => user.default)?.handle ?? schema.users[0]?.handle ?? "");
	const [shownEarlier, setShownEarlier] = useState(0);
	const dateRef = useRef<HTMLInputElement>(null);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState("");
	useEffect(() => {
		onDraftChange?.(Boolean(body.trim()));
	}, [body, onDraftChange, readOnly]);
	const [latest, ...earlier] = newestLogEntriesFirst(entries.filter((entry) => !entry.auto));
	const visibleEarlier = earlier.slice(0, shownEarlier);
	const remaining = earlier.length - visibleEarlier.length;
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
		<h3 className={sectionHeadingClass}>{title}</h3>
		{!readOnly && onAppend ? <form onSubmit={(event) => { event.preventDefault(); void post(); }} className="flex items-center gap-1 rounded-[10px] border border-gray-300 py-1 pl-3.5 pr-1 transition-colors focus-within:border-blue-500 dark:border-gray-600 dark:focus-within:border-blue-400">
			<input aria-label="New update" placeholder="Add an update…" value={body} onChange={(event) => { setBody(event.target.value); onDraftChange?.(Boolean(event.target.value.trim())); }} className="h-8 min-w-0 flex-1 bg-transparent text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none dark:text-gray-100 dark:placeholder:text-gray-500" />
			{/* Date and author read as quiet text; the native controls sit underneath, so pickers and keyboard input still work. */}
			<span className="relative shrink-0">
				<button type="button" onClick={() => { const input = dateRef.current; if (input?.showPicker) input.showPicker(); else input?.focus(); }} className={GHOST_CLASS}>{date === localDate() ? "Today" : date} ▾</button>
				<input ref={dateRef} aria-label="Update date" type="date" tabIndex={-1} value={date} onChange={(event) => setDate(event.target.value || localDate())} className="pointer-events-none absolute inset-0 opacity-0" />
			</span>
			<span className={`relative shrink-0 rounded-md has-[select:focus-visible]:ring-2 has-[select:focus-visible]:ring-blue-500 ${GHOST_CLASS}`}>
				{author || "Author"} ▾
				<select aria-label="Update author" value={author} onChange={(event) => setAuthor(event.target.value)} className="absolute inset-0 cursor-pointer opacity-0">{schema.users.map((user) => <option key={user.handle} value={user.handle}>{user.name ? `${user.name} (${user.handle})` : user.handle}</option>)}</select>
			</span>
			<button type="submit" disabled={!body.trim() || busy} className="ml-1 h-8 shrink-0 rounded-[7px] bg-blue-600 px-3.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50">{busy ? "Posting…" : "Post"}</button>
		</form> : null}
		{error ? <p role="alert" className="text-sm text-red-600">{error}</p> : null}
		{latest ? <article aria-label="Latest update" className="space-y-1.5 rounded-lg bg-gray-50 px-4 py-3 dark:bg-white/5">
			<UpdateMeta entry={latest} latest />
			<UpdateBody entry={latest} />
		</article> : <p className="text-sm text-gray-500 dark:text-gray-400">No updates yet</p>}
		{visibleEarlier.length ? <ol aria-label="Earlier updates" className="ml-2 space-y-4 border-l border-gray-200 pl-5 pt-1 dark:border-gray-700">
			{visibleEarlier.map((entry, index) => <li key={`${entry.createdAt}-${index}`} className="relative space-y-1">
				<span aria-hidden="true" className="absolute -left-[25px] top-1 h-2 w-2 rounded-circle bg-gray-300 ring-4 ring-white dark:bg-gray-500 dark:ring-gray-800" />
				<UpdateMeta entry={entry} />
				<UpdateBody entry={entry} />
			</li>)}
		</ol> : null}
		{earlier.length ? <div className="flex items-center gap-4 text-xs">
			{remaining > 0 ? <button type="button" onClick={() => setShownEarlier((count) => count + EARLIER_PAGE)} className="font-medium text-blue-700 hover:underline dark:text-blue-300">
				{visibleEarlier.length
					? `Show ${plural(Math.min(remaining, EARLIER_PAGE), "more update")}`
					: earlier.length > EARLIER_PAGE ? `Show ${EARLIER_PAGE} of ${earlier.length} earlier updates` : `Show ${plural(earlier.length, "earlier update")}`}
			</button> : null}
			{visibleEarlier.length ? <button type="button" onClick={() => setShownEarlier(0)} className="text-gray-500 hover:text-gray-800 hover:underline dark:text-gray-400 dark:hover:text-gray-200">Hide earlier updates</button> : null}
		</div> : null}
	</section>;
}
