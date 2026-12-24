// A quality as a chip. On its own and small: pages that only name a quality
// do not load the player chips and item art of an item's history with it.
import { cn } from "@hype/ui/lib/utils";
import type { CSSProperties } from "react";
import { qualityColor } from "@/lib/items";

/** `--q`: the quality colour, for washes and markers of one item. */
export const qualityVar = (quality: string | null | undefined) =>
	({ "--q": qualityColor(quality) }) as CSSProperties;

/**
 * The quality as a chip: a wash of the quality colour under normal ink, so
 * it reads in light and dark whatever the colour is.
 */
export function QualityChip({
	quality,
	className,
}: {
	quality: string;
	className?: string;
}) {
	return (
		<span
			className={cn(
				"inline-flex items-center gap-1.5 rounded-full bg-[color-mix(in_srgb,var(--q)_22%,transparent)] px-2.5 py-0.5 font-semibold text-xs",
				className
			)}
			style={qualityVar(quality)}
		>
			<span
				aria-hidden
				className="inline-block size-2 shrink-0 rounded-full bg-(--q)"
			/>
			{quality}
		</span>
	);
}
