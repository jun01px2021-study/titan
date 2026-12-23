// The items a code-defined pack pays: its set bonus, and what each of its
// challenges pays on its own.
import {
	ChallengeRewardModel,
	ChallengeSetRewardModel,
	type mongoose,
	StoreItemModel,
} from "@hype/db";

import type { SeasonPack, SeasonReward } from "./season-pack";

type Id = mongoose.Types.ObjectId;

/** Store item ids of the rewards, or the legacy ids that are missing. */
export async function rewardItems(
	rewards: SeasonReward[]
): Promise<
	{ items: { itemId?: Id; quantity: number }[] } | { missing: string[] }
> {
	if (rewards.length === 0) {
		return { items: [] };
	}
	const found = await StoreItemModel.find(
		{ legacyId: { $in: rewards.map((r) => r.itemLegacyId) } },
		{ _id: 1, legacyId: 1 }
	).lean();
	const ids = new Map(found.map((i) => [Number(i.legacyId), i._id]));
	const missing = rewards
		.filter((r) => !ids.has(r.itemLegacyId))
		.map((r) => String(r.itemLegacyId));
	if (missing.length > 0) {
		return { missing: [...new Set(missing)] };
	}
	return {
		items: rewards.map((r) => ({
			itemId: ids.get(r.itemLegacyId),
			quantity: r.quantity,
		})),
	};
}

/** A pack's rewards by store item id: the set bonus, then per challenge. */
export async function packRewards(
	pack: Pick<SeasonPack, "challenges" | "rewards">
) {
	const bonus = pack.rewards ?? [];
	const goals = pack.challenges.flatMap((c, goal) =>
		(c.rewards ?? []).map((reward) => ({ goal, reward }))
	);
	const found = await rewardItems([...bonus, ...goals.map((g) => g.reward)]);
	if ("missing" in found) {
		return found;
	}
	return {
		bonus: found.items.slice(0, bonus.length),
		goals: found.items
			.slice(bonus.length)
			.map((item, i) => ({ ...item, goal: goals[i]?.goal ?? 0 })),
	};
}

/** Writes the rewards of a pack that is being made, in its transaction. */
export async function writePackRewards(
	rewards: Exclude<
		Awaited<ReturnType<typeof packRewards>>,
		{ missing: string[] }
	>,
	setId: Id,
	challengeIds: readonly Id[],
	session: mongoose.ClientSession
) {
	if (rewards.bonus.length > 0) {
		await ChallengeSetRewardModel.insertMany(
			rewards.bonus.map((r) => ({ ...r, setId })),
			{ session }
		);
	}
	if (rewards.goals.length > 0) {
		await ChallengeRewardModel.insertMany(
			rewards.goals.map(({ goal, itemId, quantity }) => ({
				challengeId: challengeIds[goal],
				itemId,
				quantity,
			})),
			{ session }
		);
	}
}
