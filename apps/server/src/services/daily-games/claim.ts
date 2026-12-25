// Claims today's coin: one coin and one stamp a UTC day, and the weekly bonus
// with the 7th stamp. The coin, the stamp and the bonus are one transaction.
import { rollWeeklyBonus } from "@hype/contracts/daily-games/rewards";
import type { ClaimResponse, Reward } from "@hype/contracts/daily-games/types";
import {
	claimCoin,
	claimStatus,
	dayKey,
} from "@hype/contracts/daily-games/week";
import { withTransaction } from "@hype/db/lib/tx";

import {
	assertCanPlay,
	type DailyOptions,
	type DailyPlayer,
	ensureAccount,
	lockedAccount,
	type Session,
	saveAccount,
} from "./account";
import { newSeed, streamsFrom, WEEKLY_STREAM } from "./deal";
import { DailyGamesError } from "./errors";
import { payRewards } from "./pay";
import { loadRewardPool } from "./pool";
import { dailyGamesState } from "./state";

async function claimInside(
	player: DailyPlayer,
	today: string,
	seed: string,
	session: Session
): Promise<Reward[] | null> {
	const stored = await lockedAccount(player, session);
	const claimed = claimCoin(stored.core, today);
	if (!claimed) {
		throw new DailyGamesError(
			claimStatus(stored.core, today) === "claimed"
				? "ALREADY_CLAIMED"
				: "POCKET_FULL"
		);
	}
	await saveAccount(stored, claimed.account, session);
	if (!claimed.weekComplete) {
		return null;
	}
	const pool = await loadRewardPool(session);
	return await payRewards(
		player,
		rollWeeklyBonus(streamsFrom(seed)(WEEKLY_STREAM), pool),
		{
			meta: { day: today, week: claimed.account.weeksCompleted },
			reason: "daily-games.week",
			ref: { id: stored.id, type: "DailyGamesAccount" },
		},
		session
	);
}

/**
 * Claims today's coin for `player`. Throws ALREADY_CLAIMED, POCKET_FULL or
 * BANNED; a second request at the same moment gets ALREADY_CLAIMED.
 */
export async function claimDailyCoin(
	player: DailyPlayer,
	{ now = new Date(), seed = newSeed() }: DailyOptions = {}
): Promise<ClaimResponse> {
	await assertCanPlay(player, now);
	await ensureAccount(player);
	const today = dayKey(now.getTime());
	const weeklyBonus = await withTransaction((session) =>
		claimInside(player, today, seed, session)
	);
	return { state: await dailyGamesState(player, now), weeklyBonus };
}
