import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { BranchIndexingIndicator } from './BranchIndexingIndicator';
import LanguageToggle from './schema/LanguageToggle.tsx';
import { useSchema } from './schema/SchemaProvider.tsx';
import { useOfflineSave } from '../contexts/OfflineModeContext.tsx';
import { milestoneTerminology } from '../utils/milestone-terminology.ts';
import CloseIcon from './CloseIcon.tsx';
import { usePicker } from './SelectControl.tsx';

interface NavigationProps {
    projectName: string;
    /** Receives the place where a view puts its Filter button. */
    filterSlotRef?: (element: HTMLDivElement | null) => void;
    loadingMessage?: string | null;
    onNewTask: () => void;
    onNewDraft: () => void;
}

/** The page title for a path, named as the sidebar names the page. */
const pageTitle = (pathname: string, milestonePlural: string): string | null => {
    const titles: Record<string, string> = {
        board: 'Kanban Board',
        tasks: 'All Tasks',
        milestones: milestonePlural,
        drafts: 'Drafts',
        statistics: 'Statistics',
        settings: 'Settings',
        documentation: 'Documentation',
        decisions: 'Decisions',
    };
    return titles[pathname.split('/')[1] ?? ''] ?? null;
};

const PRIMARY_CLASS = 'inline-flex h-9 items-center bg-blue-500 text-sm font-medium text-white transition-colors duration-200 hover:bg-blue-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 focus-visible:ring-offset-2 dark:bg-blue-600 dark:hover:bg-blue-700 dark:focus-visible:ring-offset-gray-900';
const OUTLINE_CLASS = 'rounded-md border border-stone-300 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-stone-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-gray-600 dark:text-gray-200 dark:hover:bg-gray-800';

/** "+ New task", with the other things to create behind its caret. It reads the same on every page. */
function CreateMenu({ onNewTask, onNewDraft }: Pick<NavigationProps, 'onNewTask' | 'onNewDraft'>) {
    const navigate = useNavigate();
    const { schema } = useSchema();
    const milestoneTerms = milestoneTerminology(schema);
    const picker = usePicker({
        label: 'Create something else',
        search: false,
        groups: () => [{ rows: [
            { text: 'Draft', onPick: onNewDraft },
            { text: milestoneTerms.singular, onPick: () => navigate('/milestones', { state: { addMilestone: true } }) },
            { text: 'Document', onPick: () => navigate('/documentation/new') },
        ] }],
    });
    return (
        <div className="inline-flex">
            <button type="button" onClick={onNewTask} className={`${PRIMARY_CLASS} whitespace-nowrap rounded-l-md pl-4 pr-3`}>+ New task</button>
            <button {...picker.triggerProps} className={`${PRIMARY_CLASS} rounded-r-md border-l border-white/30 px-2`}>
                <svg aria-hidden="true" className="h-3 w-3" viewBox="0 0 12 12" fill="none"><path d="M2 4 6 8 10 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </button>
            {picker.menu}
        </div>
    );
}

const Navigation: React.FC<NavigationProps> = ({projectName, filterSlotRef, loadingMessage, onNewTask, onNewDraft}) => {
    const saveActions = useOfflineSave();
    const { schema } = useSchema();
    const { pathname } = useLocation();
    const title = pageTitle(pathname, milestoneTerminology(schema).plural);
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
    const project = projectName || 'Loading...';
    return (
        <nav className="relative px-3 sm:px-8 h-18 border-b border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 transition-colors duration-200">
            <div className="h-full flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2.5">
                    {title ? <>
                        <span className="truncate text-sm font-medium text-gray-500 dark:text-gray-400">{project}</span>
                        <span aria-hidden="true" className="text-lg text-gray-300 dark:text-gray-600">/</span>
                        <h1 className="truncate text-xl font-bold text-gray-900 dark:text-gray-100">{title}</h1>
                    </> : <h1 className="truncate text-xl font-bold text-gray-900 dark:text-gray-100">{project}</h1>}
                </div>
                <div className="flex shrink-0 items-center gap-1 sm:gap-3">
                    <BranchIndexingIndicator message={loadingMessage} />
                    <div ref={filterSlotRef} className="flex items-center gap-1 empty:hidden sm:gap-3" />
                    {saveActions ? <>
                        <button
                            type="button"
                            onClick={() => { void runSave(false); }}
                            disabled={saving || !saveActions.canSaveDirectly}
                            title={saveActions.canSaveDirectly ? 'Save to the selected local HTML file' : 'Direct Save requires a browser with file access; use Save As'}
                            className={OUTLINE_CLASS}
                        >Save</button>
                        <button
                            type="button"
                            onClick={() => { void runSave(true); }}
                            disabled={saving}
                            className={OUTLINE_CLASS}
                        >Save As</button>
                    </> : null}
                    <LanguageToggle />
                    <CreateMenu onNewTask={onNewTask} onNewDraft={onNewDraft} />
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
