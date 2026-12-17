import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { FieldRegistry } from "../../../schema/field-registry.ts";
import { getDefaultTaskSchema } from "../../../schema/default-schema.ts";
import type { SchemaField, SchemaSection, TaskSchema } from "../../../schema/types.ts";
import { apiClient } from "../../lib/api.ts";
import { useSnapshotMode } from "../../contexts/SnapshotModeContext.tsx";

interface SchemaContextValue {
	schema: TaskSchema;
	registry: FieldRegistry;
	/** False while the built-in schema stands in for the project's, until its first request settles. */
	ready: boolean;
	field: (key: string) => SchemaField | undefined;
	section: (id: string) => SchemaSection | undefined;
	refresh: () => Promise<void>;
}

const fallbackSchema = getDefaultTaskSchema();
const fallbackRegistry = new FieldRegistry(fallbackSchema);
const SchemaContext = createContext<SchemaContextValue>({
	schema: fallbackSchema,
	registry: fallbackRegistry,
	ready: true,
	field: (key) => fallbackSchema.fields[key],
	section: (id) => fallbackSchema.sections[id],
	refresh: async () => {},
});

export function SchemaProvider({
	children,
	initialSchema,
}: {
	children: ReactNode;
	initialSchema?: TaskSchema;
}) {
	const snapshotMode = useSnapshotMode();
	const [schema, setSchema] = useState<TaskSchema>(initialSchema ?? fallbackSchema);
	const [ready, setReady] = useState(initialSchema !== undefined || snapshotMode);
	const requestId = useRef(0);
	const refresh = useCallback(async () => {
		if (snapshotMode) return;
		const id = ++requestId.current;
		const next = await apiClient.fetchSchema();
		if (id !== requestId.current) return;
		setSchema(next);
		setReady(true);
	}, [snapshotMode]);
	useEffect(() => {
		if (snapshotMode) return;
		const onUpdate = () => {
			// An uninitialized project has no server schema yet. The built-in schema stays usable.
			void refresh().catch(() => setReady(true));
		};
		onUpdate();
		window.addEventListener("backlog-data-updated", onUpdate);
		return () => {
			requestId.current += 1;
			window.removeEventListener("backlog-data-updated", onUpdate);
		};
	}, [refresh, snapshotMode]);
	const value = useMemo<SchemaContextValue>(
		() => ({
			schema,
			registry: new FieldRegistry(schema),
			ready,
			field: (key) => schema.fields[key],
			section: (id) => schema.sections[id],
			refresh,
		}),
		[schema, ready, refresh],
	);
	return <SchemaContext.Provider value={value}>{children}</SchemaContext.Provider>;
}

export function useSchema(): SchemaContextValue {
	return useContext(SchemaContext);
}
