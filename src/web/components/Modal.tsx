import React, { useEffect, useRef } from "react";
import CloseIcon from "./CloseIcon.tsx";

/** An open menu takes Escape first: focus is on its expanded trigger or inside its listbox. */
export const isOpenMenuTarget = (target: EventTarget | null): boolean =>
	target instanceof Element && Boolean(target.closest('[aria-expanded="true"], [role="listbox"]'));

interface ModalProps {
	isOpen: boolean;
	onClose: () => void;
	title: React.ReactNode;
	subtitle?: React.ReactNode;
	headerTop?: React.ReactNode;
	/** Controls shown beside the title on the same row, e.g. the title inputs while editing. */
	titleControls?: React.ReactNode;
	children: React.ReactNode;
	maxWidthClass?: string; // e.g., "max-w-4xl"
	disableEscapeClose?: boolean; // when true, Escape and backdrop click won't close (child can handle it)
	actions?: React.ReactNode; // optional actions rendered in header before close
	initialFocusRef?: React.RefObject<HTMLElement | null>;
	scrollKey?: string;
	hideCloseButton?: boolean;
	/** On large screens, grow with the content up to the viewport height; past that, the children manage their own scrolling. */
	fullHeight?: boolean;
}

const Modal: React.FC<ModalProps> = ({
	isOpen,
	onClose,
	title,
	subtitle,
	headerTop,
	titleControls,
	children,
	maxWidthClass = "max-w-2xl",
	disableEscapeClose,
	actions,
	initialFocusRef,
	scrollKey,
	hideCloseButton = false,
	fullHeight = false,
}) => {
	const dialogRef = useRef<HTMLDivElement | null>(null);
	const onCloseRef = useRef(onClose);
	const disableEscapeCloseRef = useRef(disableEscapeClose);
	const initialFocusRefRef = useRef(initialFocusRef);
	onCloseRef.current = onClose;
	disableEscapeCloseRef.current = disableEscapeClose;
	initialFocusRefRef.current = initialFocusRef;

	useEffect(() => {
		if (!isOpen) {
			return;
		}

		const dialog = dialogRef.current;
		if (!dialog) {
			return;
		}

		const ownerDocument = dialog.ownerDocument;
		const activeElement = ownerDocument.activeElement;
		const previouslyFocused = activeElement && "focus" in activeElement ? (activeElement as HTMLElement) : null;
		const previousOverflow = ownerDocument.body.style.overflow;
		const handleKeyDown = (event: KeyboardEvent) => {
			if (event.key === "Escape") {
				if (isOpenMenuTarget(event.target)) return;
				event.preventDefault();
				event.stopPropagation();
				if (!disableEscapeCloseRef.current) {
					onCloseRef.current();
				}
				return;
			}

			if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
				event.preventDefault();
				event.stopPropagation();
				if (!dialog.contains(ownerDocument.activeElement)) {
					dialog.focus();
				}
				return;
			}

			if (event.key !== "Tab") {
				return;
			}

			const focusable = Array.from(
				dialog.querySelectorAll<HTMLElement>(
					'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
				),
			);
			const first = focusable[0];
			const last = focusable.at(-1);
			if (!first || !last) {
				event.preventDefault();
				dialog.focus();
				return;
			}
			if (!dialog.contains(ownerDocument.activeElement)) {
				event.preventDefault();
				event.stopPropagation();
				(event.shiftKey ? last : first).focus();
			} else if (event.shiftKey && (ownerDocument.activeElement === first || ownerDocument.activeElement === dialog)) {
				event.preventDefault();
				last.focus();
			} else if (!event.shiftKey && ownerDocument.activeElement === last) {
				event.preventDefault();
				first.focus();
			}
		};

		ownerDocument.addEventListener("keydown", handleKeyDown, true);
		ownerDocument.body.style.overflow = "hidden";
		(initialFocusRefRef.current?.current ?? dialog).focus();

		return () => {
			ownerDocument.removeEventListener("keydown", handleKeyDown, true);
			ownerDocument.body.style.overflow = previousOverflow;
			if (previouslyFocused?.isConnected) {
				previouslyFocused.focus();
			}
		};
	}, [isOpen]);

	useEffect(() => {
		if (isOpen && dialogRef.current) dialogRef.current.scrollTop = 0;
	}, [isOpen, scrollKey]);

	if (!isOpen) return null;

	return (
		<div
			className={`fixed inset-0 bg-black/40 dark:bg-black/60 flex items-start justify-center z-50 p-4 ${fullHeight ? "lg:p-6" : ""}`}
			onClick={disableEscapeClose ? undefined : onClose}
			role="presentation"
		>
			<div
				ref={dialogRef}
				className={`bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-600 shadow-2xl ${maxWidthClass} w-full overflow-y-auto transition-colors duration-200 ${fullHeight ? "max-h-full lg:flex lg:flex-col lg:overflow-hidden" : "max-h-[94vh]"}`}
				onClick={(event) => event.stopPropagation()}
				role="dialog"
				tabIndex={-1}
				aria-modal="true"
				aria-labelledby="modal-title"
			>
				<div className={`sticky top-0 z-10 ${headerTop ? "gap-2" : "gap-4"} border-b border-gray-200 bg-white/95 px-6 py-3 backdrop-blur supports-[backdrop-filter]:bg-white/75 dark:border-gray-700 dark:bg-gray-800/95 supports-[backdrop-filter]:dark:bg-gray-800/75 ${headerTop ? "flex flex-col items-stretch" : subtitle || titleControls ? "flex items-start" : "flex items-center"}`}>
					{headerTop ? <div className="flex min-h-9 min-w-0 items-center pr-64 text-sm text-gray-500 dark:text-gray-400">{headerTop}</div> : null}
					<div className="min-w-0 flex-1">
						<div className={titleControls ? "flex min-w-0 items-start gap-4" : undefined}>
							<h2 id="modal-title" className={`${headerTop ? "text-xl leading-snug" : subtitle ? "flex min-h-9 items-center text-xl leading-snug" : "truncate text-base"} ${titleControls ? "shrink-0" : ""} font-semibold text-gray-900 dark:text-gray-100`}>
								{title}
							</h2>
							{titleControls ? <div className="min-w-0 flex-1">{titleControls}</div> : null}
						</div>
						{subtitle ? <div className={`${headerTop ? "mt-2" : "mt-1"} flex flex-wrap items-center gap-1.5`} aria-label="Task fields">{subtitle}</div> : null}
					</div>
					<div className={`${headerTop ? "absolute right-6 top-3" : "ml-auto"} flex shrink-0 items-center justify-end gap-2`}>
						{actions}
					{!hideCloseButton && <button
							type="button"
							onClick={onClose}
							disabled={disableEscapeClose}
							className="text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded p-1 transition-colors duration-200 w-8 h-8 flex items-center justify-center focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
							aria-label="Close modal"
						>
							<CloseIcon />
						</button>}
					</div>
				</div>
				<div className={fullHeight ? "px-6 pt-4 pb-6 lg:flex lg:min-h-0 lg:flex-1 lg:flex-col lg:p-0" : "px-6 pt-4 pb-6"}>{children}</div>
			</div>
		</div>
	);
};

export default Modal;
