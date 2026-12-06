import type { ChecklistItem, LogInput, SectionValue } from "../../../markdown/sections.ts";
import type { TaskSchema } from "../../../schema/types.ts";
import OtherContent from "./OtherContent.tsx";
import SectionBlock from "./SectionBlock.tsx";
import { useSchema } from "./SchemaProvider.tsx";
import { useDisplayLanguage } from "./DisplayLanguageContext.tsx";

export function sectionOrder(schema: TaskSchema): string[] {
	const keys = Object.keys(schema.sections);
	return keys.flatMap((key) => schema.sections[key]?.translation_of
		? []
		: [key, ...keys.filter((candidate) => schema.sections[candidate]?.translation_of === key)]);
}

interface Props {
	values: Record<string, SectionValue>;
	baselineValues?: Record<string, SectionValue>;
	other?: string;
	mode: "view" | "edit";
	onChange: (id: string, value: string | ChecklistItem[]) => void;
	onToggleChecklist?: (id: string, index: number, checked: boolean) => void | Promise<void>;
	onAddChecklist?: (id: string, text: string) => void | Promise<void>;
	checklistBusy?: boolean;
	readOnly?: boolean;
	onAppendLog?: (id: string, entry: LogInput) => void | Promise<void>;
	onLogDraftChange?: (id: string, hasDraft: boolean) => void;
	exclude?: string[];
}

export default function SchemaSections({ values, baselineValues, other, mode, onChange, onToggleChecklist, onAddChecklist, checklistBusy, readOnly, onAppendLog, onLogDraftChange, exclude = [] }: Props) {
	const { schema, registry } = useSchema();
	const { lang } = useDisplayLanguage();
	const roots = sectionOrder(schema).filter((id) => !schema.sections[id]?.translation_of && !exclude.includes(id));
	const block = (id: string, fallbackLang?: string, title?: string) => <SectionBlock key={id} sectionId={id} title={title} value={values[id]} mode={mode} onChange={(value) => onChange(id, value)} onToggleChecklist={(index, checked) => onToggleChecklist?.(id, index, checked)} onAddChecklist={(text) => onAddChecklist?.(id, text)} checklistBusy={checklistBusy} readOnly={readOnly} onAppendLog={(entry) => onAppendLog?.(id, entry)} onLogDraftChange={(hasDraft) => onLogDraftChange?.(id, hasDraft)} fallbackLang={fallbackLang} />;
	return <>
		{roots.map((id) => {
			const group = registry.translationGroup(id, "section").filter((member) => !exclude.includes(member));
			if (mode === "edit") {
				const changed = group.filter((member) => values[member] !== baselineValues?.[member]);
				return <div key={id}><div className={group.length > 1 ? "grid gap-4 md:grid-cols-2" : ""}>{group.map((member) => block(member))}</div>{group.length > 1 && changed.length === 1 ? <p className="mt-2 text-xs text-amber-700 dark:text-amber-300">{schema.sections[changed[0] ?? ""]?.lang?.toUpperCase() ?? "Content"} changed. Check the translation.</p> : null}</div>;
			}
			const selected = group.find((member) => schema.sections[member]?.lang === lang && values[member]) ?? group.find((member) => values[member]) ?? id;
			const fallback = schema.sections[selected]?.lang !== lang && group.length > 1 ? schema.sections[selected]?.lang : undefined;
			// One heading per section in view mode; the language switch picks the content, not the label.
			return <div key={id}>{block(selected, fallback, schema.sections[id]?.title)}</div>;
		})}
		<OtherContent other={other} />
	</>;
}
