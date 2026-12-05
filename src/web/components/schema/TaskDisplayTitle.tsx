import type { Task } from "../../../types/index.ts";
import { useDisplayLanguage, FallbackLanguageCode } from "./DisplayLanguageContext.tsx";
import { useSchema } from "./SchemaProvider.tsx";
import type { FieldValue } from "../../../schema/field-registry.ts";

export function useTaskDisplay() {
	const { schema, registry } = useSchema();
	const { lang, defaultLanguage } = useDisplayLanguage();
	const resolve = (task: Task, key: string) =>
		lang ? registry.resolveDisplay(task, key, lang) : { value: registry.getField(task, key), lang: undefined, fallback: false };
	const title = (task: Task) => resolve(task, "title");
	const showFallback = (fallback: boolean) => fallback && lang !== defaultLanguage;
	const fieldValue = (task: Task, key: string): FieldValue | undefined => {
		if (schema.fields[key]?.lang || registry.translationGroup(key).length > 1) return resolve(task, key).value;
		const supplied = (task as Task & { fields?: Record<string, FieldValue> }).fields;
		return supplied?.[key] ?? registry.getField(task, key);
	};
	return { resolve, title, showFallback, fieldValue, lang };
}

export default function TaskDisplayTitle({ task }: { task: Task }) {
	const { title, showFallback } = useTaskDisplay();
	const resolved = title(task);
	return <>{String(resolved.value ?? "")}{showFallback(resolved.fallback) && <FallbackLanguageCode lang={resolved.lang} />}</>;
}
