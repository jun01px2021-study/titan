// The colour a reward glows in: the light inside the open box and the edge of
// its card. Pure: no three.js, so the choice is tested on its own.
//
// - Titan items, chests and flairs: their rarity colour (`qualityColor` of
//   @hype/contracts/items, the same colour as their frame on the site).
// - A TF2 quality name (Strange, Unusual, Genuine…): TF2's own colour, as
//   the TF2 backpack and the Outpost show it.
// - Credits, gems, Lucky Coins, Titan Plus and no reward: warm gold.
//
// Always "#rrggbb", which both three.js and a 2D canvas read.

import { normalizeQuality, qualityHex } from "@hype/contracts/items";
import type { Quality } from "@hype/contracts/tf2-trading/item-spec";
import { QUALITY_COLOR } from "@hype/contracts/tf2-trading/quality-color";

import type { GiftReward } from "./reward-kind";

/** The warm light inside the box for tokens (and before a reward is known). */
export const TOKEN_GLOW = "#ffd58a";

const NOT_LETTERS = /[^a-z]/g;

/** "Self-Made" → "selfmade", "Collector's" → "collectors". */
function tf2Quality(quality: string): Quality | null {
	const key = quality.toLowerCase().replace(NOT_LETTERS, "");
	return Object.hasOwn(QUALITY_COLOR, key) ? (key as Quality) : null;
}

/**
 * A quality's colour: the titan rarity, else the TF2 quality, else the
 * Common grey (as `qualityColor` gives for an unknown quality).
 */
export function rewardColour(quality: string | null | undefined): string {
	const titan = normalizeQuality(quality);
	if (titan) {
		return `#${qualityHex(titan).toLowerCase()}`;
	}
	const tf2 = tf2Quality(quality ?? "");
	if (tf2) {
		return QUALITY_COLOR[tf2].toLowerCase();
	}
	return `#${qualityHex("Common").toLowerCase()}`;
}

/** The light inside the open box: the reward's quality, gold for tokens. */
export function rewardGlow(reward: GiftReward | null | undefined): string {
	if (!reward || reward.kind === "token") {
		return TOKEN_GLOW;
	}
	return rewardColour(reward.quality);
}
