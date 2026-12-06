import type React from "react";

/** Every person shown in the task view (owner, reporter, update and history authors) uses this one blue pill. */
export default function UserChip({ children, title }: { children: React.ReactNode; title?: string }) {
	return <span data-user-chip title={title} className="inline-block max-w-full truncate rounded-md bg-blue-100 px-2 py-0.5 align-middle leading-snug text-blue-800 dark:bg-blue-900/50 dark:text-blue-200">{children}</span>;
}
