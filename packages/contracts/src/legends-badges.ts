// Legend badges (#870): helping bring a legend down earns that legend's
// badge, one per legend (by slot, the same legend in every season). A defeat
// is its season pool emptied or its robot killed on a game server. The tier
// goes up with repeat defeats of that legend or a top place on its board.
// Granted by apps/server/src/services/legends/badges.ts when a legend falls,
// and caught up from the ledger by the `legends-badges` job.
import { z } from "zod";

export const LEGEND_BADGE_TIERS = ["Bronze", "Silver", "Gold"] as const;
export type LegendBadgeTier = 0 | 1 | 2;
/** A place this high on a beaten legend's board is Gold. */
export const LEGEND_BADGE_GOLD_RANK = 3;
/** A place this high is at least Silver. */
export const LEGEND_BADGE_SILVER_RANK = 10;

/**
 * The tier of a legend badge (pure): one defeat is Bronze, two Silver, three
 * or more Gold; a top 10 place on any of its defeats is at least Silver and a
 * top 3 place Gold.
 */
export function legendBadgeTier(
	defeats: number,
	bestRank: number | null
): LegendBadgeTier {
	const byDefeats = Math.min(Math.max(defeats, 1), 3) - 1;
	let byRank = 0;
	if (bestRank !== null && bestRank > 0) {
		if (bestRank <= LEGEND_BADGE_GOLD_RANK) {
			byRank = 2;
		} else if (bestRank <= LEGEND_BADGE_SILVER_RANK) {
			byRank = 1;
		}
	}
	return Math.max(byDefeats, byRank) as LegendBadgeTier;
}

export const legendBadgeSchema = z.object({
	/** Their best place on the board of one of its defeats. */
	bestRank: z.number().int().nullable(),
	/** Defeats of this legend they took part in. */
	defeats: z.number().int(),
	grantedAt: z.string(),
	/** When the newest of those defeats happened. */
	lastBeatenAt: z.string(),
	name: z.string(),
	slot: z.number().int(),
	tier: z.number().int().min(0).max(2),
});
export type LegendBadge = z.infer<typeof legendBadgeSchema>;
