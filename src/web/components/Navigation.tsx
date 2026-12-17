import React, { useEffect, useState } from 'react';
import { BranchIndexingIndicator } from './BranchIndexingIndicator';
import ThemeToggle from './ThemeToggle';
import LanguageToggle from './schema/LanguageToggle.tsx';
import { useOfflineSave } from '../contexts/OfflineModeContext.tsx';
import CloseIcon from './CloseIcon.tsx';

interface NavigationProps {
    projectName: string;
    loadingMessage?: string | null;
}

const Navigation: React.FC<NavigationProps> = ({projectName, loadingMessage}) => {
    const saveActions = useOfflineSave();
    const [saving, setSaving] = useState(false);
    const [saveMessage, setSaveMessage] = useState<{text: string; error: boolean} | null>(null);

    useEffect(() => {
        if (!saveMessage || saveMessage.error) return;
        const timer = window.setTimeout(() => setSaveMessage(null), 5000);
        return () => window.clearTimeout(timer);
    }, [saveMessage]);

    const runSave = async (asNewFile: boolean) => {
        if (!saveActions || saving) return;
        setSaving(true);
        setSaveMessage(null);
        try {
            const result = asNewFile ? await saveActions.saveAs() : await saveActions.save();
            const text = result === 'cancelled' ? 'Save canceled; your edits remain open.'
                : result === 'downloaded' ? 'Downloaded a new HTML copy. The open file was not replaced.'
                : asNewFile ? 'Saved as a new HTML file.' : 'Saved to the selected HTML file.';
            setSaveMessage({text, error: false});
        } catch (error) {
            setSaveMessage({text: error instanceof Error ? error.message : String(error), error: true});
        } finally {
            setSaving(false);
        }
    };
    return (
        <nav className="relative px-3 sm:px-8 h-18 border-b border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 transition-colors duration-200">
            <div className="h-full flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                    <h1 className="truncate text-xl font-bold text-gray-900 dark:text-gray-100">{projectName || 'Loading...'}</h1>
                    <span className="hidden md:inline text-sm text-gray-500 dark:text-gray-400">powered by</span>
                    <a
                        href="https://backlog.md"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="hidden md:inline text-sm text-stone-600 hover:text-stone-700 dark:text-stone-400 dark:hover:text-stone-300 hover:underline transition-colors duration-200"
                    >
                        Backlog.md
                    </a>
                </div>
                <div className="flex shrink-0 items-center gap-1 sm:gap-3">
                    <BranchIndexingIndicator message={loadingMessage} />
                    {saveActions ? <>
                        <button
                            type="button"
                            onClick={() => { void runSave(false); }}
                            disabled={saving || !saveActions.canSaveDirectly}
                            title={saveActions.canSaveDirectly ? 'Save to the selected local HTML file' : 'Direct Save requires a browser with file access; use Save As'}
                            className="rounded-md border border-stone-300 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-stone-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-gray-600 dark:text-gray-200 dark:hover:bg-gray-800"
                        >Save</button>
                        <button
                            type="button"
                            onClick={() => { void runSave(true); }}
                            disabled={saving}
                            className="rounded-md border border-stone-300 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-stone-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-gray-600 dark:text-gray-200 dark:hover:bg-gray-800"
                        >Save As</button>
                    </> : <a
                        href="/api/export/html"
                        download="backlog-snapshot.html"
                        className="rounded-md border border-stone-300 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-stone-100 dark:border-gray-600 dark:text-gray-200 dark:hover:bg-gray-800"
                    >
                        Export HTML
                    </a>}
                    <LanguageToggle />
                    <ThemeToggle />
                </div>
            </div>
            {saveMessage && <div role="status" className={`absolute left-3 right-3 sm:left-auto sm:right-8 top-full z-50 mt-2 flex max-w-md items-start gap-3 rounded-md border bg-white px-3 py-2 text-sm shadow-lg dark:bg-gray-900 ${saveMessage.error ? 'border-red-400 text-red-700 dark:text-red-300' : 'border-stone-300 text-gray-700 dark:border-gray-600 dark:text-gray-200'}`}>
                <span>{saveMessage.text}</span>
                <button type="button" aria-label="Dismiss save message" onClick={() => setSaveMessage(null)} className="mt-0.5"><CloseIcon /></button>
            </div>}
        </nav>
    );
};

export default Navigation;
