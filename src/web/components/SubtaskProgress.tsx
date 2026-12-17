/** The "completed of total" subtask count a parent task shows on the board and in All Tasks. */
export default function SubtaskProgress({ progress }: { progress: { completed: number; total: number } }) {
	return (
		<span
			className="inline-flex items-center gap-1 whitespace-nowrap text-[10px] font-medium tabular-nums text-blue-600 dark:text-blue-300"
			role="progressbar"
			aria-label="Subtask progress"
			aria-valuemin={0}
			aria-valuemax={progress.total}
			aria-valuenow={progress.completed}
			title={`${progress.completed} of ${progress.total} subtasks complete`}
		>
			<svg className="h-3 w-3 shrink-0" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
				<path d="M3 1.5h4l2 2V10.5H3z" />
				<path d="M7 1.5v2h2M4.5 6h3M4.5 8h3" />
			</svg>
			{progress.completed}/{progress.total}
		</span>
	);
}
