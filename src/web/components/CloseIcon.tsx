/** The one X behind every close, cancel, dismiss and clear control. */
export default function CloseIcon({ className = "" }: { className?: string }) {
	return (
		<svg className={`h-4 w-4 shrink-0 ${className}`} fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
			<path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
		</svg>
	);
}
