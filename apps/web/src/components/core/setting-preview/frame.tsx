import { cn } from "@hype/ui/lib/utils";
import type { ReactNode } from "react";

/**
 * The rounded 4:3 window that shows a look: the theme tiles, and the drawing
 * beside every setting that changes how something looks.
 */
export function PreviewFrame({
	active = false,
	children,
	className,
}: {
	/** Ringed: the picked one of several. */
	active?: boolean;
	children: ReactNode;
	className?: string;
}) {
	return (
		<span
			className={cn(
				"relative block aspect-[4/3] overflow-hidden rounded-xl ring-1 ring-foreground/10 transition-shadow",
				active && "ring-2 ring-foreground",
				className
			)}
		>
			{children}
		</span>
	);
}
