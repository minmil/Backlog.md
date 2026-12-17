import React from "react";
import type { Task } from "../../types";
import { formatPriorityLabel } from "../../utils/priority-config.ts";
import { PILL_CLASS } from "./task-table-layout.ts";
import FieldValue from "./schema/FieldValue.tsx";
import EnumBadge from "./schema/EnumBadge.tsx";
import TaskDisplayTitle, { useTaskDisplay } from "./schema/TaskDisplayTitle.tsx";
import { FallbackLanguageCode } from "./schema/DisplayLanguageContext.tsx";
import { useSchema } from "./schema/SchemaProvider.tsx";

interface MilestoneTaskRowProps {
	task: Task;
	isDone: boolean;
	columns: string[];
	gridTemplateColumns: string;
	minWidth: string;
	dateFormat?: string;
	statusColor: (status: string) => string;
	priorityColor: (priority?: string) => string;
	onEditTask: (task: Task) => void;
	onDragStart: (event: React.DragEvent, task: Task) => void;
	onDragEnd: (event: React.DragEvent) => void;
}

const DragHandle = () => (
	<svg className="w-4 h-4 text-gray-400 cursor-grab active:cursor-grabbing" viewBox="0 0 24 24" fill="currentColor">
		<circle cx="9" cy="6" r="1.5" />
		<circle cx="15" cy="6" r="1.5" />
		<circle cx="9" cy="12" r="1.5" />
		<circle cx="15" cy="12" r="1.5" />
		<circle cx="9" cy="18" r="1.5" />
		<circle cx="15" cy="18" r="1.5" />
	</svg>
);

const MilestoneTaskRow: React.FC<MilestoneTaskRowProps> = ({
	task, isDone, columns, gridTemplateColumns, minWidth, dateFormat, statusColor, priorityColor,
	onEditTask, onDragStart, onDragEnd,
}) => {
	const { schema, registry } = useSchema();
	const { fieldValue, resolve, showFallback } = useTaskDisplay();
	return <div
		draggable
		onDragStart={(event) => onDragStart(event, task)}
		onDragEnd={onDragEnd}
		onClick={() => onEditTask(task)}
		className="group grid gap-3 items-center px-3 py-2.5 hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors cursor-pointer"
		style={{ gridTemplateColumns, minWidth }}
	>
		<div className="w-6 flex justify-center opacity-40 group-hover:opacity-100 transition-opacity"><DragHandle /></div>
		{columns.map((key) => {
			if (key === "id") return <div key={key} className={`text-xs font-mono text-gray-500 dark:text-gray-400 whitespace-nowrap ${isDone ? "opacity-60" : ""}`}>{task.id}</div>;
			if (key === "title") return <div key={key} className="min-w-0 overflow-hidden">
				<span className={`text-sm truncate block whitespace-nowrap ${isDone ? "line-through text-gray-500 opacity-60" : "text-gray-900 dark:text-gray-100"}`}><TaskDisplayTitle task={task} /></span>
			</div>;
			const value = fieldValue(task, key);
			const centered = key === "status" || key === "priority";
			const display = resolve(task, key);
			return <div key={key} className={`${centered ? "text-center" : "text-xs text-gray-500 dark:text-gray-400 whitespace-nowrap"} ${isDone ? "opacity-60" : ""}`}>
				{key === "status" ? <span className={`${PILL_CLASS} ${statusColor(String(value ?? ""))}`}>{value}</span>
					: key === "priority" ? value ? <span className={`${PILL_CLASS} ${priorityColor(String(value))}`}>{formatPriorityLabel(String(value), schema.fields.priority?.values)}</span> : <span className="text-xs text-gray-300 dark:text-gray-600">—</span>
					: schema.fields[key]?.type === "enum" && value ? <EnumBadge fieldKey={key} value={String(value)} options={schema.fields[key]?.values} />
					: <><FieldValue fieldKey={key} value={value} variant="cell" dateFormat={dateFormat} urgency={registry.urgency(task, key)} userDisplay={schema.ui.milestone_tasks.user_display} />{showFallback(display.fallback) && <FallbackLanguageCode lang={display.lang} />}</>}
			</div>;
		})}
	</div>;
};

export default MilestoneTaskRow;
