// The rewards of a finished challenge, within the limit staff set (#219).
import { type mongoose, UserChallengeModel } from "@hype/db";

import type { EventCtx } from "../core/registry";
import { payRewards } from "./payout";
import { type FullLimit, fullRewardLimit } from "./reward-limit";
import type { NoticeReward } from "./rewards";

/**
 * Pays `rows` and counts them as one reward of the day and week, or pays
 * nothing when a limit is full: that challenge stays unpaid. Call it once per
 * completion, after the `ChallengeUserState` lock of the player is taken. A
 * payout that gave nothing (no reward, the host's items ran out) is not counted.
 */
export async function payWithinLimit(
	ctx: EventCtx,
	player: Parameters<typeof payRewards>[1],
	userChallengeId: mongoose.Types.ObjectId,
	rows: Parameters<typeof payRewards>[2],
	how: Parameters<typeof payRewards>[3]
): Promise<{ limited: FullLimit | null; rewards: NoticeReward[] }> {
	const { occurredAt, session } = ctx;
	if (rows.length === 0) {
		return { limited: null, rewards: [] };
	}
	const limited = await fullRewardLimit(player.userId, occurredAt, session);
	const rewards = limited ? [] : await payRewards(ctx, player, rows, how);
	if (limited || rewards.length > 0) {
		await UserChallengeModel.updateOne(
			{ _id: userChallengeId },
			{
				$set: limited
					? { rewardLimited: limited.span }
					: { rewardedAt: occurredAt },
			},
			{ session }
		);
	}
	return { limited, rewards };
}
