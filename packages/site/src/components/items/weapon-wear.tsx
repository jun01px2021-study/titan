// The wear of a weapon kept in MvM (#1599): how much durability this copy has
// left, as TF2's wear name with the numbers, and as a bar. Used by the item
// tile, the hover card, the inspect window and the loadout. A weapon that
// never wears (a Legend's) and every other item have no wear: nothing shows. A
// reinforced one (#1844) has more than full durability: the bar is full, and the
// extra is its own part at the end. A broken one has the Broken look over its
// picture in place of the bar (./broken-mark.tsx).
//
// The bar takes the colour of the text around it, so it reads on the light
// and the dark site and on the hover card, which is always dark. Spans only:
// it also sits inside buttons.
import { mostDurability } from "@hype/contracts/weapon-kits";
import {
	isBrokenWear,
	isReinforced,
	type WeaponWear,
	wearWords,
} from "@hype/contracts/weapon-wear";
import { cn } from "@hype/ui/lib/utils";

import { BrokenMark } from "@/components/items/broken-mark";

/** "Field-Tested, 212 of 400", "Reinforced · 150%" or "Broken". */
export const wearText = wearWords;

/** How much of the bar normal durability takes, in percent; the rest is empty, or the extra. */
const normalWidth = (wear: WeaponWear): number =>
	isReinforced(wear)
		? Math.min(99, Math.round((wear.max * 100) / wear.left))
		: wear.percent;

/** The bar alone, as wide as its place. */
export function WearBar({
	className,
	wear,
}: {
	className?: string;
	wear: WeaponWear;
}) {
	const reinforced = isReinforced(wear);
	return (
		// biome-ignore lint/a11y/useSemanticElements: <meter> looks different in every browser and cannot take the text's colour
		<span
			aria-label="Durability left"
			aria-valuemax={reinforced ? mostDurability(wear.max) : wear.max}
			aria-valuemin={0}
			aria-valuenow={wear.left}
			aria-valuetext={wearText(wear)}
			className={cn(
				"flex h-1 w-full gap-px overflow-hidden rounded-full bg-current/25",
				className
			)}
			role="meter"
		>
			<span
				className="block h-full rounded-full bg-current"
				style={{ width: `${normalWidth(wear)}%` }}
			/>
			{reinforced ? (
				<span className="block h-full flex-1 rounded-full bg-success" />
			) : null}
		</span>
	);
}

/**
 * What lies over an item's picture: the same on every tile and in every picker
 * (#1898). The bar, or the Broken look; the picture itself takes `brokenArt`.
 */
export function WearMark({ wear }: { wear: WeaponWear }) {
	return isBrokenWear(wear) ? (
		<BrokenMark />
	) : (
		<span className="absolute inset-x-5 bottom-1 rounded-full bg-background/90 p-0.5 text-foreground">
			<WearBar wear={wear} />
		</span>
	);
}

/** The text with the bar under it, or nothing for an item without wear. */
export function WeaponWearLine({
	className,
	wear,
}: {
	className?: string;
	wear: WeaponWear | null | undefined;
}) {
	if (!wear) {
		return null;
	}
	return (
		<span className={cn("flex flex-col gap-1 tabular-nums", className)}>
			<span>{wearText(wear)}</span>
			<WearBar wear={wear} />
		</span>
	);
}
