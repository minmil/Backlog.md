import { useCallback, useSyncExternalStore } from "react";

export type SubtaskLayout = "grouped" | "flat";

const STORAGE_KEY = "backlog.subtaskLayout";
const listeners = new Set<() => void>();
// Used only where storage is unavailable, such as some exported snapshots: the choice then lasts until reload.
let unsavedLayout: SubtaskLayout = "grouped";

function read(): SubtaskLayout {
	try {
		return window.localStorage.getItem(STORAGE_KEY) === "flat" ? "flat" : "grouped";
	} catch {
		return unsavedLayout;
	}
}

function subscribe(listener: () => void): () => void {
	listeners.add(listener);
	window.addEventListener("storage", listener);
	return () => {
		listeners.delete(listener);
		window.removeEventListener("storage", listener);
	};
}

/** The one Grouped / Flat choice shared by the board and All Tasks, kept in this browser. */
export function useSubtaskLayout(): [SubtaskLayout, (layout: SubtaskLayout) => void] {
	const layout = useSyncExternalStore(subscribe, read, () => "grouped" as const);
	const setLayout = useCallback((next: SubtaskLayout) => {
		unsavedLayout = next;
		try {
			if (next === "grouped") window.localStorage.removeItem(STORAGE_KEY);
			else window.localStorage.setItem(STORAGE_KEY, next);
		} catch {
			/* Kept in unsavedLayout instead. */
		}
		for (const listener of listeners) listener();
	}, []);
	return [layout, setLayout];
}
