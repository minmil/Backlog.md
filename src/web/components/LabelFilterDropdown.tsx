import { useEffect, useRef, useState } from "react";
import { MenuSearch, matchesQuery, SEARCH_MENU_CLASS, SEARCH_MIN_OPTIONS, SELECT_OPTION_CLASS, SELECT_TRIGGER_CLASS, SelectChevron } from "./SelectControl.tsx";

interface LabelFilterDropdownProps {
	availableLabels: string[];
	selectedLabels: string[];
	onChange: (labels: string[]) => void;
	menuId: string;
	className?: string;
	label?: string;
	emptyLabel?: string;
	noOptionsLabel?: string;
	clearLabel?: string;
}

export default function LabelFilterDropdown({
	availableLabels,
	selectedLabels,
	onChange,
	menuId,
	className = "min-w-[200px]",
	label = "Labels",
	emptyLabel = "All",
	noOptionsLabel = "No labels",
	clearLabel = "Clear label filter",
}: LabelFilterDropdownProps) {
	const [isOpen, setIsOpen] = useState(false);
	const [query, setQuery] = useState("");
	const searchable = availableLabels.length > SEARCH_MIN_OPTIONS;
	const shownLabels = availableLabels.filter((item) => matchesQuery(item, query));
	const buttonRef = useRef<HTMLButtonElement | null>(null);
	const menuRef = useRef<HTMLDivElement | null>(null);

	useEffect(() => {
		if (!isOpen) return;
		const handleClickOutside = (event: MouseEvent) => {
			const target = event.target as Node;
			if (
				buttonRef.current &&
				menuRef.current &&
				!buttonRef.current.contains(target) &&
				!menuRef.current.contains(target)
			) {
				setIsOpen(false);
			}
		};
		document.addEventListener("mousedown", handleClickOutside);
		return () => document.removeEventListener("mousedown", handleClickOutside);
	}, [isOpen]);

	const toggleLabel = (label: string) => {
		const next = selectedLabels.includes(label)
			? selectedLabels.filter((item) => item !== label)
			: [...selectedLabels, label];
		onChange(next);
	};

	return (
		<div className="relative">
			<button
				type="button"
				ref={buttonRef}
				onClick={() => {
					setQuery("");
					setIsOpen((open) => !open);
				}}
				aria-expanded={isOpen}
				aria-controls={menuId}
				className={`${className} ${SELECT_TRIGGER_CLASS}`}
			>
				<div className="flex items-center justify-between gap-2">
					<span>{label}</span>
					<span className="text-xs text-gray-500 dark:text-gray-400">
						{selectedLabels.length === 0
							? emptyLabel
							: selectedLabels.length === 1
								? selectedLabels[0]
								: `${selectedLabels.length} selected`}
					</span>
				</div>
			</button>
			<SelectChevron />
			{isOpen && (
				<div
					id={menuId}
					ref={menuRef}
					className={`absolute mt-2 w-[220px] ${SEARCH_MENU_CLASS}`}
				>
					{searchable ? (
						<MenuSearch
							autoFocus
							value={query}
							onChange={(event) => setQuery(event.target.value)}
							onKeyDown={(event) => {
								if (event.key !== "Escape") return;
								setIsOpen(false);
								buttonRef.current?.focus();
							}}
						/>
					) : null}
					<div className="max-h-64 overflow-y-auto p-1.5">
						{shownLabels.length === 0 ? (
							<div className="px-3 py-2 text-sm text-gray-500 dark:text-gray-400">{query ? "Nothing matches" : noOptionsLabel}</div>
						) : (
							shownLabels.map((label) => {
								const isSelected = selectedLabels.includes(label);
								return (
									<label
										key={label}
										className={`flex items-center gap-2 cursor-pointer ${SELECT_OPTION_CLASS}`}
									>
										<input
											type="checkbox"
											checked={isSelected}
											onChange={() => toggleLabel(label)}
											className="h-4 w-4 text-blue-600 border-gray-300 dark:border-gray-600 rounded focus:ring-blue-500"
										/>
										<span className="truncate">{label}</span>
									</label>
								);
							})
						)}
					</div>
					{selectedLabels.length > 0 && (
						<button
							type="button"
							className="w-full text-left px-3 py-2 text-xs text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/30 border-t border-gray-200 dark:border-gray-700"
							onClick={() => {
								onChange([]);
								setIsOpen(false);
							}}
						>
							{clearLabel}
						</button>
					)}
				</div>
			)}
		</div>
	);
}
