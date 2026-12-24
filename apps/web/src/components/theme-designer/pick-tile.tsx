"use client";

import { cn } from "@hype/ui/lib/utils";
import type { ReactNode } from "react";

/** A choice shown as a picture with its name under it, as wide as its place. */
export function PickTile({
	children,
	className,
	label,
	onPick,
	selected,
}: {
	/** The picture; it fills the tile. */
	children: ReactNode;
	/** Classes of the picture's box. */
	className?: string;
	label: string;
	onPick: () => void;
	selected: boolean;
}) {
	return (
		<button
			aria-pressed={selected}
			className="group/pick w-full min-w-0 rounded-xl text-left focus-visible:outline-none"
			onClick={onPick}
			type="button"
		>
			<span
				className={cn(
					"relative block aspect-video overflow-hidden rounded-xl bg-muted ring-1 ring-border transition-shadow group-hover/pick:ring-2 group-hover/pick:ring-foreground/40 group-focus-visible/pick:ring-3 group-focus-visible/pick:ring-ring",
					selected && "ring-2 ring-primary group-hover/pick:ring-primary",
					className
				)}
			>
				{children}
			</span>
			<span
				className={cn(
					"block truncate px-0.5 pt-1.5 pb-1 text-xs",
					selected ? "font-medium" : "text-muted-foreground"
				)}
			>
				{label}
			</span>
		</button>
	);
}
