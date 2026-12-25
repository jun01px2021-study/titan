// The look of a weapon that broke in game (#1599): its picture is grey and
// faded (`brokenArt`), and over it lie a veil, cracks and the word "Broken"
// (`BrokenMark`). The same on every tile, in every picker, on the hover card
// and in the item window. The colours are the site's own, so it reads on the
// light and the dark site; a box that is always dark passes `dark`.
import {
	isBrokenWear,
	type WeaponWear,
	weaponWearName,
} from "@hype/contracts/weapon-wear";
import { cn } from "@hype/ui/lib/utils";

/** The cracks, drawn in a 100 by 100 box: one from edge to edge, four off it. */
const CRACKS =
	"M58 0 50 17 59 29 44 47 55 60 41 78 47 100M59 29 78 34 100 24M44 47 25 43 14 52 0 49M55 60 72 66 80 80 100 84M41 78 26 84 18 100";

/** The class of a broken weapon's picture; nothing for any other item. */
export const brokenArt = (
	wear: WeaponWear | null | undefined
): string | undefined =>
	isBrokenWear(wear) ? "opacity-50 grayscale" : undefined;

/**
 * Goes over the picture, in a box that is `relative` and cuts what is outside.
 * Spans only: it also sits inside buttons.
 */
export function BrokenMark({
	className,
	label = true,
}: {
	className?: string;
	/** Off on a tile in a line of text, which has no room for the word. */
	label?: boolean;
}) {
	return (
		<span
			className={cn(
				"pointer-events-none absolute inset-0 overflow-hidden bg-background/30 filter-none",
				className
			)}
			data-broken=""
		>
			<svg
				aria-hidden
				className="absolute inset-0 size-full fill-none"
				preserveAspectRatio="none"
				strokeLinejoin="bevel"
				viewBox="0 0 100 100"
			>
				{/* The gap, and the dark line in it. */}
				<path className="stroke-background" d={CRACKS} strokeWidth="4" />
				<path className="stroke-foreground/75" d={CRACKS} strokeWidth="1.2" />
			</svg>
			{label ? (
				<span className="absolute bottom-1 left-1/2 -translate-x-1/2 rounded bg-background px-1 font-bold font-sans text-[10px] text-destructive leading-4">
					{weaponWearName(0)}
				</span>
			) : null}
		</span>
	);
}
