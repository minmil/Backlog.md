import { useState } from 'react';
import { Outlet } from 'react-router-dom';
import SideNavigation from './SideNavigation';
import Navigation from './Navigation';
import { HealthIndicator, HealthSuccessToast } from './HealthIndicator';
import { DuplicateIdWarning } from './DuplicateIdWarning';
import type { DuplicateRepairPlan } from '../../core/duplicate-task-repair';
import { type Task, type Document, type Decision } from '../../types';
import { FilterSlotContext } from './TaskFilterControls';

interface LayoutProps {
	projectName: string;
	showSuccessToast: boolean;
	onDismissToast: () => void;
	tasks: Task[];
	docs: Document[];
	decisions: Decision[];
	isLoading: boolean;
	loadingMessage?: string | null;
	error?: Error | null;
	onRefreshData: () => Promise<void>;
	duplicateRepairPlan?: DuplicateRepairPlan | null;
	onNewTask: () => void;
	onNewDraft: () => void;
}

export default function Layout({
	projectName,
	showSuccessToast,
	onDismissToast,
	tasks,
	docs,
	decisions,
	isLoading,
	loadingMessage,
	error,
	onRefreshData,
	duplicateRepairPlan = null,
	onNewTask,
	onNewDraft,
}: LayoutProps) {
	const [filterSlot, setFilterSlot] = useState<HTMLElement | null>(null);
	return (
		<div className="h-screen bg-gray-50 dark:bg-gray-900 flex overflow-hidden transition-colors duration-200">
			<HealthIndicator />
			<SideNavigation 
				taskCount={tasks.length}
				docs={docs}
				decisions={decisions}
				isLoading={isLoading}
				error={error}
				onRetry={onRefreshData}
				onRefreshData={onRefreshData}
			/>
			<div className="flex-1 flex flex-col min-h-0 min-w-0">
				<Navigation projectName={projectName} filterSlotRef={setFilterSlot} loadingMessage={loadingMessage} onNewTask={onNewTask} onNewDraft={onNewDraft} />
				<DuplicateIdWarning plan={duplicateRepairPlan} onRepaired={onRefreshData} />
				{/* `relative` keeps visually hidden (absolutely positioned) content inside this scroll area. Without it, such content far down a long view extends the page itself, which then scrolls past the app. */}
				<main className="relative flex-1 min-h-0 min-w-0 overflow-y-auto overflow-x-hidden">
					<FilterSlotContext.Provider value={filterSlot}>
						<Outlet context={{ tasks, docs, decisions, isLoading, onRefreshData }} />
					</FilterSlotContext.Provider>
				</main>
			</div>
			{showSuccessToast && (
				<HealthSuccessToast onDismiss={onDismissToast} />
			)}
		</div>
	);
}
