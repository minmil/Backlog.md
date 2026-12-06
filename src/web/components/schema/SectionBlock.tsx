import MDEditor from "@uiw/react-md-editor";
import { useState, type ReactElement } from "react";
import type { ChecklistItem, LogEntry, LogInput, SectionValue } from "../../../markdown/sections.ts";
import AcceptanceCriteriaEditor from "../AcceptanceCriteriaEditor.tsx";
import MermaidMarkdown from "../MermaidMarkdown.tsx";
import { useTheme } from "../../contexts/ThemeContext.tsx";
import { useSchema } from "./SchemaProvider.tsx";
import LanguagePill from "./LanguagePill.tsx";
import SelectControl from "../SelectControl.tsx";
import { FallbackLanguageCode } from "./DisplayLanguageContext.tsx";
import LogEntryRow, { newestLogEntriesFirst } from "./LogEntryRow.tsx";
import { sectionHeadingClass } from "../section-heading.ts";
import UserChip from "./UserChip.tsx";

interface Props {
	sectionId: string;
	value: SectionValue | undefined;
	mode: "view" | "edit";
	onChange?: (value: string | ChecklistItem[]) => void;
	onToggleChecklist?: (index: number, checked: boolean) => void | Promise<void>;
	onAddChecklist?: (text: string) => void | Promise<void>;
	checklistBusy?: boolean;
	readOnly?: boolean;
	onAppendLog?: (entry: LogInput) => void | Promise<void>;
	onLogDraftChange?: (hasDraft: boolean) => void;
	fallbackLang?: string;
	bare?: boolean;
	/** Overrides the section's own title, e.g. the root title for a translated member in view mode. */
	title?: string;
}

export default function SectionBlock({ sectionId, value, mode, onChange, onToggleChecklist, onAddChecklist, checklistBusy, readOnly, onAppendLog, onLogDraftChange, fallbackLang, bare = false, title: titleOverride }: Props): ReactElement | null {
	const { schema } = useSchema();
	const { theme } = useTheme();
	const section = schema.sections[sectionId];
	const [author, setAuthor] = useState(() => schema.users.find((user) => user.default)?.handle ?? schema.users[0]?.handle ?? "");
	const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
	const [body, setBody] = useState("");
	const [addingItem, setAddingItem] = useState(false);
	const [newItem, setNewItem] = useState("");
	const [appendError, setAppendError] = useState<string | null>(null);
	const [savingLog, setSavingLog] = useState(false);
	const saveLog = async () => {
		if (savingLog || !body.trim() || !author || !onAppendLog) return;
		setSavingLog(true);
		try {
			await onAppendLog({ author, date, body: body.trim() });
			setBody("");
			onLogDraftChange?.(false);
			setAppendError(null);
		} catch (error) {
			setAppendError(error instanceof Error ? error.message : String(error));
		} finally {
			setSavingLog(false);
		}
	};
	if (!section) return null;
	const title = titleOverride ?? section.title;
	let content: ReactElement | null = null;
	let headerExtra: ReactElement | null = null;
	if (section.kind === "markdown") {
		const text = typeof value === "string" ? value : "";
		content = mode === "view" ? (
			text ? <div className="prose prose-sm !max-w-none wmde-markdown" data-color-mode={theme}><MermaidMarkdown source={text} /></div> : <p className="text-sm text-gray-500 dark:text-gray-400">No {title.toLowerCase()}</p>
		) : (
			<div className="border border-gray-200 dark:border-gray-700 rounded-md"><MDEditor value={text} onChange={(next) => onChange?.(next ?? "")} preview="edit" height={320} data-color-mode={theme} /></div>
		);
	} else if (section.kind === "checklist") {
		const items = Array.isArray(value) ? value.filter((item): item is ChecklistItem => "checked" in item) : [];
		if (mode === "edit") {
			content = <AcceptanceCriteriaEditor criteria={items} onChange={(next) => onChange?.(next)} label="" />;
		} else {
			// "None yet" and "+ Add" sit beside the heading, so an empty list costs one line.
			headerExtra = <>
				{items.length === 0 ? <span className="text-sm text-gray-500 dark:text-gray-400">None yet</span> : null}
				{!readOnly && onAddChecklist && !addingItem ? <button type="button" onClick={() => setAddingItem(true)} className="text-sm font-medium text-blue-600 hover:underline dark:text-blue-300">+ Add</button> : null}
			</>;
			content = items.length || addingItem ? <div className="space-y-2">
				{items.length ? <ul className="space-y-2">{items.map((item) => <li key={item.index} className="flex items-center gap-2 text-sm text-gray-900 dark:text-gray-100"><input type="checkbox" checked={item.checked} disabled={readOnly || checklistBusy || !onToggleChecklist} aria-label={item.text} onChange={(event) => void onToggleChecklist?.(item.index, event.target.checked)} className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded" /><span>{item.text}</span></li>)}</ul> : null}
				{addingItem && onAddChecklist ? <form onSubmit={(event) => { event.preventDefault(); if (newItem.trim()) { void onAddChecklist(newItem.trim()); setNewItem(""); setAddingItem(false); } }} className="flex gap-2"><input autoFocus aria-label={`New ${title.toLowerCase()} item`} value={newItem} onChange={(event) => setNewItem(event.target.value)} className="min-w-0 flex-1 rounded-md border border-gray-300 px-2 py-1 text-sm text-gray-900 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100" /><button type="submit" className="text-sm text-blue-600">Add</button><button type="button" onClick={() => setAddingItem(false)} className="text-sm text-gray-500">Cancel</button></form> : null}
			</div> : null;
		}
	} else {
		const entries = Array.isArray(value) ? value.filter((item): item is LogEntry => "body" in item) : [];
		const orderedEntries = newestLogEntriesFirst(entries);
		content = (
			<div className={bare ? "" : "space-y-4"}>
				{mode === "edit" ? <form onSubmit={(event) => { event.preventDefault(); void saveLog(); }} className="mb-2 grid grid-cols-[9rem_minmax(0,1fr)] gap-4 border-b border-gray-300 pb-3 sm:grid-cols-[10.5rem_minmax(0,1fr)] dark:border-gray-600">
					<div className="min-w-0 space-y-2 py-2">
						<input aria-label="Log date" type="date" className="h-8 w-full min-w-0 rounded-md border border-gray-300 bg-white px-1 text-xs text-gray-900 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100" value={date} onChange={(event) => setDate(event.target.value)} />
						<SelectControl aria-label="Log author" className="w-full" minWidthClass="w-full" triggerClassName="!h-8 !pl-2 !pr-8 !py-1 !text-[11px]" chevronClassName="!right-2" value={author} onChange={(event) => setAuthor(event.target.value)}>{schema.users.map((user) => <option key={user.handle} value={user.handle}>{user.handle}</option>)}</SelectControl>
						<button type="submit" disabled={!body.trim() || !author || !onAppendLog || savingLog} className="h-8 w-full rounded-md bg-blue-600 px-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50 dark:bg-blue-700 dark:hover:bg-blue-600">{savingLog ? "Saving…" : "Save"}</button>
					</div>
					<div className="min-w-0 py-2">
						<textarea aria-label="Log entry" value={body} onChange={(event) => { setBody(event.target.value); onLogDraftChange?.(Boolean(event.target.value.trim())); }} className="min-h-28 w-full resize-y rounded-md border border-gray-300 bg-white px-2 py-1 text-sm text-gray-900 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100" />
						{appendError ? <p role="alert" className="text-xs text-red-600 dark:text-red-400">{appendError}</p> : null}
					</div>
				</form> : null}
				{orderedEntries.map((entry, index) => bare
					? <LogEntryRow key={`${entry.createdAt}-${index}`} entry={entry} />
					: <div key={`${entry.createdAt}-${index}`} className="rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-3"><div className="text-xs text-gray-500 dark:text-gray-400">{entry.author ? <><UserChip handle={entry.author} /> · </> : null}{entry.date}</div><div className="prose prose-sm !max-w-none wmde-markdown" data-color-mode={theme}><MermaidMarkdown source={entry.body} /></div></div>)}
			</div>
		);
	}
	if (bare) return <div>{content}</div>;
	return <section className="space-y-2"><div className="flex items-center gap-3"><h2 className={`flex items-center gap-2 ${sectionHeadingClass}`}><span>{title}</span>{mode === "edit" && section.lang ? <LanguagePill lang={section.lang} /> : null}{section.kind === "checklist" && Array.isArray(value) && value.length ? <span className="text-xs font-normal normal-case tracking-normal text-gray-500 dark:text-gray-400">· {value.filter((item) => "checked" in item && item.checked).length} of {value.length} done</span> : null}</h2>{headerExtra}</div>{content}{fallbackLang ? <FallbackLanguageCode lang={fallbackLang} /> : null}</section>;
}
