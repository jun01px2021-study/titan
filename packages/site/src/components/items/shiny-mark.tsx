import { SHINY_LABEL } from "@hype/contracts/shiny";
import { cn } from "@hype/ui/lib/utils";

/** Four points, thin in the middle: a glint. Drawn in a 24 by 24 box. */
const STAR =
	"M12 1C12.8 7.8 16.2 11.2 23 12 16.2 12.8 12.8 16.2 12 23 11.2 16.2 7.8 12.8 1 12 7.8 11.2 11.2 7.8 12 1Z";

function ShinyStar({ className }: { className?: string }) {
	return (
		<svg
			aria-hidden
			className={cn("shrink-0", className)}
			fill="#fff1b8"
			stroke="#3a2c06"
			strokeLinejoin="round"
			strokeWidth="2.5"
			style={{ paintOrder: "stroke" }}
			viewBox="0 0 24 24"
		>
			<path d={STAR} />
		</svg>
	);
}

/**
 * What a Shiny copy (#313) has over its picture: a slow light that passes and
 * a small star in the top left corner. It goes last in a box that is
 * `relative`; the box keeps its rarity colour. The light stands still with
 * reduced motion and in low performance mode (item-frame.css, lite.css). It
 * says nothing to a screen reader: the name does ("Shiny Champion").
 */
export function ShinyMark({
	shiny,
	starClassName,
}: {
	shiny: boolean | null | undefined;
	/** Moves the star where something else has the corner. */
	starClassName?: string;
}) {
	return shiny ? (
		<span aria-hidden className="shiny-mark" data-shiny="">
			<ShinyStar
				className={cn(
					"absolute top-[4%] left-[4%] size-[24%] max-h-6 min-h-2.5 min-w-2.5 max-w-6",
					starClassName
				)}
			/>
		</span>
	) : null;
}

/** "Shiny" next to an item, where the tile alone would not say it. */
export function ShinyPill() {
	return (
		<span className="inline-flex items-center gap-1 rounded-full bg-[#fff1b8] px-2 py-0.5 font-medium text-[#3a2c06] text-xs">
			<ShinyStar className="size-3" />
			{SHINY_LABEL}
		</span>
	);
}
