// Who can redeem a comeback code (#538): a player who was away for as long as
// the code asks. They can redeem it before their first game back, or in the
// first days after it. Every play record we keep counts, the imports of the
// old site included (../welcome-boost/history). Someone who never played is a
// new player, not a returning one.
import { COMEBACK_RETURN_DAYS } from "@hype/contracts/comeback-codes";
import { CouponClaimModel, ProfileModel, ServerConnectModel } from "@hype/db";

import { type HistoryPlayer, playHistory } from "../welcome-boost/history";
import type { ClientSession, ObjectId } from "./types";

const DAY_MS = 86_400_000;

export interface ComebackBreak {
	/** Their last game before the break; null when only old, undated records exist. */
	since: Date | null;
}

/** The first join since `from`: when the player came back. */
async function firstJoinSince(
	steamId: string,
	from: Date,
	session: ClientSession
): Promise<Date> {
	const join = await ServerConnectModel.findOne(
		{ createdAt: { $gte: from }, steamId },
		{ createdAt: 1 },
		{ session, sort: { createdAt: 1 } }
	).lean<{ createdAt?: Date }>();
	return join?.createdAt ?? from;
}

/**
 * The break of at least `awayDays` days a player is in, or came back from
 * within `COMEBACK_RETURN_DAYS`; null when there is none.
 */
export async function comebackBreak(
	userId: string | ObjectId,
	awayDays: number,
	now: Date,
	session: ClientSession
): Promise<ComebackBreak | null> {
	const player = await ProfileModel.findOne(
		{ userId },
		{ lastPlayedAt: 1, legacyId: 1, steamId: 1, userId: 1 },
		{ session }
	).lean<HistoryPlayer>();
	if (!player) {
		return null;
	}
	const awayMs = awayDays * DAY_MS;
	const { last, older } = await playHistory(player, { session });
	if (!last) {
		return older ? { since: null } : null;
	}
	if (now.getTime() - last.getTime() >= awayMs) {
		return { since: last };
	}
	// They play again: only the first days back count.
	const from = new Date(now.getTime() - COMEBACK_RETURN_DAYS * DAY_MS);
	const earlier = await playHistory(player, { before: from, session });
	if (!earlier.last) {
		// Joins are kept for a year, so an undated game is at least that old.
		return earlier.older ? { since: null } : null;
	}
	const back = await firstJoinSince(player.steamId, from, session);
	return back.getTime() - earlier.last.getTime() >= awayMs
		? { since: earlier.last }
		: null;
}

/** They already redeemed another comeback code for this return. */
export async function usedComeback(
	userId: string | ObjectId,
	couponId: ObjectId,
	{ since }: ComebackBreak,
	session: ClientSession
): Promise<boolean> {
	const other = await CouponClaimModel.exists({
		...(since ? { claimedAt: { $gt: since } } : {}),
		comeback: true,
		couponId: { $ne: couponId },
		userId,
	}).session(session);
	return other !== null;
}
