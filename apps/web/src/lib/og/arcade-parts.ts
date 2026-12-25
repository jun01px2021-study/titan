/**
 * What the coinflip and giveaway cards share (#435): a player's name, an
 * item's picture on its quality colour and "3 items worth $12.50". Pure.
 */
import { plainPlayerName } from "@hype/contracts/colour-codes";
import { itemImageUrl, qualityColor } from "@hype/contracts/items";
import { compactCents } from "@hype/contracts/number-format";

import { brandCardStill } from "@/components/items/brand-cards/spec";

import type { DetailItem } from "./detail-art";
import { clampText, countOf } from "./text";

/** The name the API sends for a player whose profile is gone. */
const UNKNOWN_PLAYER = "Unknown player";
const NAME_MAX = 32;

/** A player's name without colour codes, null when it is not known. */
export function knownName(
	player: { name: string } | null | undefined
): string | null {
	const name = clampText(plainPlayerName(player?.name), NAME_MAX);
	return name && name !== UNKNOWN_PLAYER ? name : null;
}

/** An item's picture as the arcade shows it, on its quality colour. */
export const itemArt = (item: {
	image: string;
	name: string;
	quality: string;
}): DetailItem => ({
	color: qualityColor(item.quality),
	src: item.image
		? (brandCardStill(item.image, item.name) ?? itemImageUrl(item.image))
		: null,
});

/** "3 items worth $12.50" (integer cents); a part that is 0 is left out. */
export const itemsWorth = (
	count: number,
	cents: number,
	joiner = " worth "
): string =>
	[
		count > 0 ? countOf(count, "item") : "",
		cents > 0 ? compactCents(cents) : "",
	]
		.filter(Boolean)
		.join(joiner);
