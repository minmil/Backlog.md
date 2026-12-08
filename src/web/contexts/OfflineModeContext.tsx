import { createContext, useContext, type ReactNode } from "react";

export interface OfflineSaveActions {
	save: () => Promise<"saved" | "cancelled">;
	saveAs: () => Promise<"saved" | "downloaded" | "cancelled">;
	canSaveDirectly: boolean;
}

const OfflineModeContext = createContext<OfflineSaveActions | null>(null);

export function OfflineModeProvider({ saveActions, children }: { saveActions: OfflineSaveActions; children: ReactNode }) {
	return <OfflineModeContext.Provider value={saveActions}>{children}</OfflineModeContext.Provider>;
}

export function useOfflineSave(): OfflineSaveActions | null {
	return useContext(OfflineModeContext);
}
