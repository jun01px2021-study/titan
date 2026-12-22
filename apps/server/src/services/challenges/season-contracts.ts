// The festive contracts of a season (#482). A season's Flair reward (Santa
// Hat 2026) counts turn-ins of contracts tagged with the season
// (Contract.season, services/flair/season.ts), and the owner chose the daily
// contracts as the festive ones for Christmas 2026. The
// `contracts-ensure-season-tag` job tags them while no contract carries the
// season yet; after that staff own the tag (edits in the contract editor
// stay), the same way the season pack is made once (./season-pack.ts).
import {
	CHRISTMAS_2026,
	type FlairSeason,
} from "@hype/contracts/flair-catalog";
import { ContractModel, STAFF_CONTRACT_FILTER } from "@hype/db";

/** A board offer that lasts a day or less: the contracts restocked daily. */
export const DAILY_OFFER_SECONDS = 86_400;

/**
 * The daily contracts: enabled staff contracts whose offer on the board lasts
 * at most a day. Player jobs never count (their authors would set the work),
 * nor do the job pool's own jobs (`origin`: #853, #1411), which come and go.
 */
export const DAILY_CONTRACT_FILTER = {
	...STAFF_CONTRACT_FILTER,
	enabled: true,
	expireSeconds: { $gt: 0, $lte: DAILY_OFFER_SECONDS },
	origin: null,
} as const;

export interface EnsureSeasonTagResult {
	/** Why nothing was tagged: tagged before, season over, or no daily contract. */
	reason?: "exists" | "ended" | "none";
	season: string;
	tagged: number;
}

/**
 * Tag the daily contracts with `season` when no contract carries it and the
 * season has not ended. A contract already in another season keeps it. A
 * second run is a no-op, so a tag staff remove or add later stays.
 */
export async function ensureSeasonContracts(
	season: FlairSeason = CHRISTMAS_2026,
	now = new Date()
): Promise<EnsureSeasonTagResult> {
	const done = (reason: EnsureSeasonTagResult["reason"]) => ({
		reason,
		season: season.id,
		tagged: 0,
	});
	if (await ContractModel.exists({ season: season.id })) {
		return done("exists");
	}
	if (now.getTime() >= season.until) {
		return done("ended");
	}
	const result = await ContractModel.updateMany(
		{ ...DAILY_CONTRACT_FILTER, season: { $in: [null, ""] } },
		{ $set: { season: season.id } }
	);
	if (result.modifiedCount === 0) {
		return done("none");
	}
	return { season: season.id, tagged: result.modifiedCount };
}
