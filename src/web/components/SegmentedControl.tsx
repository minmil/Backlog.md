import type React from "react";

export interface SegmentedOption<T extends string> {
	value: T;
	label: React.ReactNode;
	disabled?: boolean;
	title?: string;
}

interface Props<T extends string> {
	options: SegmentedOption<T>[];
	value: T | undefined;
	onChange: (value: T) => void;
	"aria-label": string;
	size?: "sm" | "md";
	className?: string;
}

/** The one two-or-more-way toggle: a filled track with a raised active segment. */
export default function SegmentedControl<T extends string>({ options, value, onChange, size = "sm", className = "", ...props }: Props<T>): React.ReactElement {
	const segment = size === "md" ? "h-8 px-3 text-sm" : "h-6 px-3 text-xs";
	return <div role="group" aria-label={props["aria-label"]} className={`inline-flex shrink-0 items-center gap-0.5 rounded-lg bg-gray-100 dark:bg-white/5 ${size === "md" ? "p-1" : "p-[3px]"} ${className}`}>
		{options.map((option) => {
			const active = option.value === value;
			return <button
				key={option.value}
				type="button"
				aria-pressed={active}
				disabled={option.disabled}
				title={option.title}
				onClick={() => onChange(option.value)}
				className={`${segment} rounded-md font-medium transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-40 ${active
					? "bg-white text-gray-900 shadow-sm dark:bg-white/10 dark:text-gray-100 dark:shadow-none"
					: "text-gray-500 enabled:hover:text-gray-900 dark:text-gray-400 dark:enabled:hover:text-gray-100"}`}
			>{option.label}</button>;
		})}
	</div>;
}
