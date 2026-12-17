import type { FieldValue as RegistryFieldValue } from "../../../schema/field-registry.ts";
import type { Urgency } from "../../../schema/types.ts";
import type { Milestone, Task } from "../../../types/index.ts";
import FieldInput from "./FieldInput.tsx";
import FieldValue from "./FieldValue.tsx";
import { sectionHeadingClass } from "../section-heading.ts";
import { useSchema } from "./SchemaProvider.tsx";
import { useDisplayLanguage, FallbackLanguageCode } from "./DisplayLanguageContext.tsx";

export function detailFieldOrder(schema: ReturnType<typeof useSchema>["schema"]): string[] {
	const all = Object.keys(schema.fields).filter((key) => !schema.fields[key]?.hidden);
	if (!schema.ui.task_detail.field_sections?.length && !schema.ui.task_detail.field_order.length) {
		const index = all.indexOf("status");
		if (index >= 0) {
			const additions = ["outcome", "outcome_date"].filter((key) => all.includes(key));
			for (const key of additions) all.splice(all.indexOf(key), 1);
			all.splice(index + 1, 0, ...additions);
		}
	}
	const requested = (schema.ui.task_detail.field_sections?.flatMap((section) => section.fields) ?? schema.ui.task_detail.field_order).filter((key) => all.includes(key));
	const order = [...new Set([...requested, ...all])];
	const translations = new Map<string, string[]>();
	for (const key of order) {
		const source = schema.fields[key]?.translation_of;
		if (source) translations.set(source, [...(translations.get(source) ?? []), key]);
	}
	return order.flatMap((key) => schema.fields[key]?.translation_of ? [] : [key, ...(translations.get(key) ?? [])]);
}

interface Props {
	values: Record<string, RegistryFieldValue | null>;
	onChange: (key: string, value: RegistryFieldValue | null) => void;
	mode: "view" | "edit" | "create";
	readOnly?: boolean;
	draft?: boolean;
	errors?: Record<string, string>;
	availableTasks?: Task[];
	milestones?: Milestone[];
	dateFormat?: string;
	/** Green, yellow or red for the task's dates under their overdue rule. */
	urgency?: (key: string) => Urgency | undefined;
}

export default function SchemaSidebar({ values, onChange, mode, readOnly, draft, errors, availableTasks, milestones, dateFormat, urgency }: Props) {
	const { schema, registry } = useSchema();
	const { lang, defaultLanguage } = useDisplayLanguage();
	const all = detailFieldOrder(schema);
	const configured = schema.ui.task_detail.field_sections;
	// The title pair is edited in the header, so neither title nor its translations belong in the sidebar.
	const titleGroup = registry.translationGroup("title");
	// "Other fields" offers what can be filled in; managed fields (created, updated) are set by Backlog itself.
	const groups = configured?.length
		? [...configured, ...(mode === "view" ? [] : [{ title: "Other fields", fields: all.filter((key) => !titleGroup.includes(key) && !schema.fields[key]?.managed && !configured.some((group) => group.fields.includes(key) || group.fields.includes(schema.fields[key]?.translation_of ?? ""))) }])]
		: [{ title: "", fields: all.filter((key) => !titleGroup.includes(key)) }];
	const visible = (key: string) => {
		if (key === "title" || key === "id" || schema.fields[key]?.hidden) return false;
		if ((key === "outcome" || key === "outcome_date") && values.status !== schema.fields.status?.values?.at(-1)) return false;
		const value = values[key];
		return mode !== "view" || !(value === undefined || value === null || value === "" || (Array.isArray(value) && value.length === 0));
	};
	const renderField = (key: string) => {
		const field = schema.fields[key];
		if (!field || !visible(key)) return null;
		const source = field.translation_of ?? key;
		const fallback = mode === "view" && lang && lang !== defaultLanguage && source === key && registry.translationGroup(key).length > 1 && !registry.translationGroup(key).some((member) => member !== key && schema.fields[member]?.lang === lang && values[member]);
		const editable = mode !== "view" && !readOnly && field.type !== "sequence" && !(draft && key === "status");
		const willAssign = field.type === "sequence" && mode === "create" && !draft && !values[key] && Boolean(field.scope && typeof values[field.scope] === "string" && field.prefixes?.[values[field.scope] as string]);
		return <div key={key} className="grid min-h-9 grid-cols-[6.5rem_minmax(0,1fr)] items-center gap-2 py-1 text-sm">
			<label htmlFor={editable ? `schema-field-${key}` : undefined} className="text-xs text-gray-500 dark:text-gray-400">{field.label ?? key}{field.lang ? ` (${field.lang.toUpperCase()})` : ""}</label>
			<div className="min-w-0 text-gray-800 dark:text-gray-200">
				{editable
					? <FieldInput compact fieldKey={key} value={values[key]} onChange={(value) => onChange(key, value)} error={errors?.[key]} availableTasks={availableTasks} milestones={milestones} />
					: <><FieldValue fieldKey={key} value={values[key]} variant="detail" dateFormat={dateFormat} urgency={urgency?.(key)} milestones={milestones} />{fallback ? <FallbackLanguageCode lang={field.lang} /> : null}{willAssign ? <span className="text-xs text-gray-500">Assigned on save</span> : null}</>}
			</div>
		</div>;
	};
	return <div className="space-y-5">
		{groups.map((group, index) => {
			const roots = group.fields.filter((key) => !schema.fields[key]?.translation_of);
			const fields = roots.flatMap((key) => {
				const members = registry.translationGroup(key);
				if (mode !== "view") return members;
				return [members.find((member) => schema.fields[member]?.lang === lang && visible(member)) ?? members.find(visible) ?? key];
			});
			const shown = [...new Set(fields)].filter(visible);
			if (!shown.length) return null;
			return <section key={index} aria-label={group.title || "Properties"}>
				{group.title ? <h4 className={`mb-2 ${sectionHeadingClass}`}>{group.title}</h4> : null}
				<div className="space-y-0.5">{shown.map(renderField)}</div>
			</section>;
		})}
	</div>;
}
