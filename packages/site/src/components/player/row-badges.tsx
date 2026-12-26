import type { ReactNode } from "react";

/**
 * The badges after a name in a narrow row. The name comes first (#766, #1669):
 * it takes the room it needs, and the badges stand in what is left. One that
 * does not fit is left out whole (it wraps to a hidden second line), the last
 * one first. Only then is the name cut, so give the name `min-w-0 truncate`.
 */
export function RowBadges({ children }: { children: ReactNode }) {
	return (
		<span className="flex h-6 min-w-0 shrink-[99999] flex-wrap items-center gap-x-2 overflow-hidden">
			{/* Nothing wide, first on the line: the first thing on a line never
			    wraps, so with this one every badge can. */}
			<span aria-hidden className="-me-2 h-6 w-0" />
			{children}
		</span>
	);
}
