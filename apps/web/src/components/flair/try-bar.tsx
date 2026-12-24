import type { ReactNode } from "react";

/**
 * The small bar at the foot of the page while something is tried on: its
 * picture, what it is, and the buttons to get it, wear it or go back. Shared
 * by the profile themes (theme-try-bar.tsx) and the site themes
 * (components/site-themes/site-theme-try-bar.tsx).
 */
export function TryBar({
	children,
	label,
	name,
	note,
	thumb,
}: {
	/** The buttons. */
	children: ReactNode;
	/** What the bar is, for a screen reader. */
	label: string;
	name: ReactNode;
	note: ReactNode;
	/** The picture, sized TRY_THUMB. */
	thumb: ReactNode;
}) {
	return (
		<section
			aria-label={label}
			className="fixed inset-x-3 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-40 mx-auto flex max-w-xl flex-wrap items-center gap-3 rounded-2xl bg-popover p-3 text-popover-foreground shadow-2xl md:bottom-6"
		>
			{thumb}
			{/* The buttons go under the words where both do not fit. */}
			<div className="min-w-40 flex-1">
				<p className="truncate font-semibold text-sm">{name}</p>
				<p className="text-muted-foreground text-xs">{note}</p>
			</div>
			<div className="ml-auto flex shrink-0 flex-wrap justify-end gap-2">
				{children}
			</div>
		</section>
	);
}

/** The size of the bar's picture. */
export const TRY_THUMB = "h-12 w-19 shrink-0 rounded-lg";
