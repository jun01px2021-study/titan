import { cn } from "@hype/ui/lib/utils";
import type { CSSProperties } from "react";
import "./star-row.css";

/**
 * `on` of five whole stars, drawn as one element: full ones in the text
 * colour, the rest as grey outlines. `--star` and `--star-gap` set the size.
 */
export function StarRow({
	on,
	label,
	className,
}: {
	on: number;
	/** What a screen reader says, such as "3 of 5 stars". */
	label: string;
	className?: string;
}) {
	return (
		<span
			aria-label={label}
			className={cn("star-row", className)}
			role="img"
			style={{ "--stars-on": on } as CSSProperties}
		/>
	);
}
