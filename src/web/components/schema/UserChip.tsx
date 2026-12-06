import type { SchemaUser, UserDisplay } from "../../../schema/types.ts";
import { useSchema } from "./SchemaProvider.tsx";

/** The configured initials, else the first letters of the first and last words of the name (or of the handle). */
export function userInitials(user: Pick<SchemaUser, "name" | "initials"> | undefined, handle: string): string {
	const configured = user?.initials?.trim();
	if (configured) return configured;
	const words = (user?.name ?? handle.replace(/^@/, "")).split(/[\s._-]+/).filter(Boolean);
	const first = [...(words[0] ?? "?")];
	const last = [...(words.at(-1) ?? "")];
	return (words.length > 1 ? `${first[0]}${last[0]}` : first.slice(0, 2).join("")).toUpperCase();
}

/**
 * Every person in the UI (owner, reporter, update and history authors) uses this one blue style: a pill with the
 * configured name, or a round badge with initials where a view is set to `user_display: initials`.
 */
export default function UserChip({ handle, display = "name" }: { handle: string; display?: UserDisplay }) {
	const { schema } = useSchema();
	const user = schema.users.find((candidate) => candidate.handle === handle);
	const name = user?.name ?? handle;
	if (display === "initials")
		return <span data-user-chip title={name} className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-circle bg-blue-100 px-1 align-middle text-[10px] font-semibold leading-none text-blue-700 dark:bg-blue-900/50 dark:text-blue-200">
			<span aria-hidden="true">{userInitials(user, handle)}</span><span className="sr-only">{name}</span>
		</span>;
	return <span data-user-chip title={name} className="inline-block max-w-full truncate rounded-md bg-blue-100 px-2 py-0.5 align-middle leading-snug text-blue-800 dark:bg-blue-900/50 dark:text-blue-200">{name}</span>;
}
