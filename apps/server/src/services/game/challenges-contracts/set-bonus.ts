// The bonus of a finished challenge pack: when it is reached, and paying it
// once per player and pack (titantf/titan#1773).
import {
	ChallengeSetRewardModel,
	ChallengeUserStateModel,
	type mongoose,
	PLUS_MONTH_MS,
} from "@hype/db";

import { fixRandomRewards } from "../../challenges/fixed-rewards";
import { plusMonthsLabel } from "../../challenges/rules";
import { extendPlus, notifyPlusGift } from "../../commerce/plus";
import { finishPot } from "../../item-rewards/campaign";
import { shareThings } from "../../social/moment-events-site";
import type { EventCtx } from "../core/registry";
import { payRewards } from "./payout";
import type { NoticeReward } from "./rewards";

type Id = mongoose.Types.ObjectId;

interface Pack {
	_id: Id;
	name: string;
}

/** Legacy set-bonus rule (T_CheckChallengeSet): requirement 0 = all, n = exactly n completed. */
export function setBonusReached(
	requirement: number,
	completed: number,
	total: number
): boolean {
	if (requirement < 0) {
		return false;
	}
	return requirement === 0 ? completed === total : completed === requirement;
}

/**
 * The Titan Plus months of a set bonus, paid once per user and set (the
 * marker on the user's challenge state). Returns the reward line for the
 * notice, null when nothing was paid.
 */
async function payPlusBonus(
	ctx: EventCtx,
	userId: Id,
	set: Pack,
	months: number
): Promise<{ label: string; quality: string } | null> {
	if (months <= 0) {
		return null;
	}
	const marked = await ChallengeUserStateModel.updateOne(
		{ plusSetIds: { $ne: set._id }, userId },
		{ $addToSet: { plusSetIds: set._id } },
		{ session: ctx.session }
	);
	if (marked.modifiedCount !== 1) {
		return null;
	}
	const label = plusMonthsLabel(months);
	const until = await extendPlus(userId, months * PLUS_MONTH_MS, ctx.session);
	await notifyPlusGift(
		userId,
		until,
		`Completing the ${set.name} campaign contract gave you ${label}.`,
		ctx.session
	);
	return { label, quality: "Unique" };
}

/**
 * Pays the bonus of a pack the player just finished. A pack can be finished
 * more than once: a step on hold comes back, or staff add one. Only the first
 * time pays (the mark on the user's challenge state, which exists by now);
 * null for every later one. Plus paid means the bonus was paid with it.
 */
export async function paySetBonus(
	ctx: EventCtx,
	player: { steamId: string | null; userId: Id },
	set: Pack,
	{
		fixed,
		held,
		plusMonths,
	}: {
		/** Unlocked with gems: it pays no random item (#1770). */
		fixed: boolean;
		held: boolean;
		plusMonths: number;
	}
): Promise<{ name: string; rewards: NoticeReward[] } | null> {
	const { userId } = player;
	const marked = await ChallengeUserStateModel.updateOne(
		{
			bonusSetIds: { $ne: set._id },
			plusSetIds: { $ne: set._id },
			userId,
		},
		{ $addToSet: { bonusSetIds: set._id } },
		{ session: ctx.session }
	);
	if (marked.modifiedCount !== 1) {
		return null;
	}
	const rows = await ChallengeSetRewardModel.find(
		{ setId: set._id },
		{ itemId: 1, quantity: 1 },
		{ session: ctx.session }
	).lean();
	const rowsPaid = fixed
		? await fixRandomRewards(rows, () => "", ctx.session)
		: rows;
	const rewards = await payRewards(ctx, player, rowsPaid, {
		earned: { id: String(set._id), kind: "challenge-set", name: set.name },
		name: set.name,
		pot: held ? finishPot(set._id) : null,
		reason: "challenges.setCompleted",
	});
	const plus = await payPlusBonus(ctx, userId, set, plusMonths);
	await shareThings("pack_done", userId, [{ name: set.name }], {
		session: ctx.session,
	});
	return { name: set.name, rewards: [...rewards, ...(plus ? [plus] : [])] };
}
