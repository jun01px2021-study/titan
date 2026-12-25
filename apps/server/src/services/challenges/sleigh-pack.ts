// The campaign of Smissmas Sleigh Run (titantf/titan#2046), the arcade game of
// every December: one pack a year, open as long as the game is. No year is
// written here: the `challenges-ensure-season-pack` job makes next December's
// by itself, with that year's Sleigh Pilot Cap (@hype/contracts/flair-sleigh).
//
// The website counts its challenges from runs the server has checked
// (@hype/contracts/arcade-tasks), so the pack is kept apart from SEASON_PACKS,
// whose challenges game plugins send. Rewards are paid the moment a challenge or
// the pack is finished, so nothing is left to claim when it closes. Once it is
// made it is staff's, like any other campaign.
import { sleighHatFor } from "@hype/contracts/flair-sleigh";
import { siteItemLegacyId } from "@hype/contracts/site-items";
import { sleighSeason } from "@hype/contracts/sleigh-season";

import { ensureSiteLook } from "../inventory/site-items";
import {
	type EnsurePackResult,
	ensureSeasonPack,
	type SeasonPack,
	type SeasonReward,
} from "./season-pack";

/** Store items of the set bonus (legacy ids). */
const XP_ITEM = 2302;
const GEMS_ITEM = 2303;

/** The cap of the year as a reward; none once the drawn years are used up. */
function capOf(year: number): SeasonReward[] {
	const id = sleighHatFor(year);
	const itemLegacyId = id ? siteItemLegacyId({ id, source: "flair" }) : null;
	return itemLegacyId === null ? [] : [{ itemLegacyId, quantity: 1 }];
}

/** The pack of the December of `year`. */
export function sleighPack(year: number): SeasonPack {
	const cap = capOf(year);
	const prize = cap.length > 0 ? `the Sleigh Pilot Cap of ${year}, ` : "";
	return {
		// The Arcade category's own banner (./arcade-pack.ts).
		banner: "/arcade/farm/tf2/harvest-day-1280.webp",
		category: "Arcade",
		challenges: [
			{
				description: "Deliver 100 presents in Smissmas Sleigh Run.",
				module: "arcade_sleigh_present",
				name: "Special Delivery",
				points: 100,
			},
			{
				description: "Reach the tree 3 times in Smissmas Sleigh Run.",
				module: "arcade_sleigh_tree",
				name: "Home by Midnight",
				points: 3,
			},
			{
				description: "Score 40,000 points in one run of Smissmas Sleigh Run.",
				module: "arcade_sleigh_score",
				name: "Top of the Nice List",
				points: 40_000,
			},
		],
		description: `Fly Smissmas Sleigh Run in the arcade before December ends. Finish all three for ${prize}5,000 XP and 250 Gems.`,
		expiresAt: new Date(Date.UTC(year + 1, 0, 1)),
		image: "/arcade/sleigh/campaign.webp",
		key: `sleigh-run-${year}`,
		name: `Smissmas Sleigh Run ${year}`,
		plusMonths: 0,
		rewards: [
			...cap,
			{ itemLegacyId: XP_ITEM, quantity: 5000 },
			{ itemLegacyId: GEMS_ITEM, quantity: 250 },
		],
		unlockAt: new Date(Date.UTC(year, 11, 1)),
	};
}

/**
 * Puts this December's pack in place; null outside December. The cap gets its
 * store item first: event looks are kept out of the item list until then.
 */
export async function ensureSleighPack(
	now = new Date()
): Promise<EnsurePackResult | null> {
	const { open, year } = sleighSeason(now);
	if (!open) {
		return null;
	}
	const cap = sleighHatFor(year);
	if (cap) {
		await ensureSiteLook(cap);
	}
	return await ensureSeasonPack(sleighPack(year), now);
}
