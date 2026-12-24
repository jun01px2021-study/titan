// The chests of the community rewards as store items, and the grant everyone
// who helped gets the moment the goal is met. What the places get on top is
// paid when the week ends (./community-payout.ts).
import {
	COMMUNITY_GOAL,
	COMMUNITY_GOAL_REWARD,
	type CommunityReward,
	communityGoalText,
	communityTopText,
	multiplyCommunityReward,
} from "@hype/contracts/community-rewards";
import type { ItemSource } from "@hype/contracts/item-source";
import type { SeasonChestTier } from "@hype/contracts/season-rewards";
import { type mongoose, StoreItemModel } from "@hype/db";

import { CHEST_ITEM_IDS } from "../game/economy/levelup";
import { type FoundRef, itemRefs, recordFound } from "../inventory/found";
import { grantItemToMany } from "../inventory/items";

type Id = mongoose.Types.ObjectId;

/** The chest item of each tier (the level-up chests, by legacy id). */
export const CHEST_LEGACY_IDS: Record<SeasonChestTier, number> = {
	epic: CHEST_ITEM_IDS.Epic,
	legendary: CHEST_ITEM_IDS.Legendary,
	rare: CHEST_ITEM_IDS.Rare,
	uncommon: CHEST_ITEM_IDS.Uncommon,
};

export type ChestItems = Map<SeasonChestTier, Id>;

/** Store item ids of the chests in these rewards; throws when one is missing. */
export async function chestItems(
	rewards: readonly CommunityReward[]
): Promise<ChestItems> {
	const tiers = new Set(rewards.flatMap((r) => r.chests.map((c) => c.tier)));
	const items = await StoreItemModel.find(
		{ legacyId: { $in: [...tiers].map((t) => CHEST_LEGACY_IDS[t]) } },
		{ _id: 1, legacyId: 1 }
	)
		.lean<{ _id: Id; legacyId: number }[]>()
		.exec();
	const out: ChestItems = new Map();
	for (const tier of tiers) {
		const item = items.find((i) => i.legacyId === CHEST_LEGACY_IDS[tier]);
		if (!item) {
			throw new Error(
				`Community reward chest ${CHEST_LEGACY_IDS[tier]} missing`
			);
		}
		out.set(tier, item._id);
	}
	return out;
}

/** The chests of the goal's own reward at this multiplier. */
export const goalChestItems = (multiplier: number): Promise<ChestItems> =>
	chestItems([multiplyCommunityReward(COMMUNITY_GOAL, multiplier)]);

interface GoalWeek {
	_id: Id;
	byPlace: boolean;
	/** The one stored on the week (#148). */
	multiplier: number;
	week: number;
}

function goalMessage({ byPlace, multiplier }: GoalWeek): string {
	if (!byPlace) {
		return "You have received a legendary chest for participating and helping to complete this week's community goal. Next week's reward may be different.";
	}
	const reward =
		multiplier > 1
			? `reward (x${multiplier} this week): ${communityGoalText(multiplier)}`
			: COMMUNITY_GOAL_REWARD;
	return `You helped to complete this week's community goal: here is your ${reward}. ${communityTopText(multiplier)}`;
}

/** Give each of these players the goal's reward, in the caller's transaction. */
export async function grantGoalReward(
	players: readonly { steamId: string; userId: Id }[],
	week: GoalWeek,
	items: ChestItems,
	session: mongoose.ClientSession,
	now: Date
): Promise<void> {
	const { chests } = multiplyCommunityReward(COMMUNITY_GOAL, week.multiplier);
	const copies = chests.flatMap(({ count, tier }) =>
		Array.from({ length: count }, () => tier)
	);
	const refs = players.map((): FoundRef[] => []);
	const earned: ItemSource = {
		kind: "community-challenge",
		numbers: [week.week],
	};
	for (const tier of copies) {
		const itemId = items.get(tier);
		if (!itemId) {
			throw new Error(`No item for a ${tier} chest`);
		}
		// Through the item gateway: serials, history and the drops feed, and
		// each copy's level rolled by the server like grantItems.
		// biome-ignore lint/performance/noAwaitInLoops: one transaction, one write at a time
		const ids = await grantItemToMany(players, itemId, session, {
			activity: "community-challenge",
			earned,
			origin: "reward",
			ref: { id: week._id, type: "CommunityChallengeWeek" },
		});
		for (const [i, ref] of itemRefs(ids, itemId).entries()) {
			refs[i]?.push(ref);
		}
	}
	// The found-items inbox: one entry and one notification each.
	await recordFound(
		{
			earned,
			method: "reward",
			notice: () => ({
				message: goalMessage(week),
				payload: { week: week.week, weekId: String(week._id) },
				title: `Community goal: week ${week.week}`,
				type: "challenges.community.reward",
			}),
			recipients: players.map(({ steamId, userId }, i) => ({
				refs: refs[i] ?? [],
				steamId,
				userId,
			})),
		},
		session,
		now
	);
}
