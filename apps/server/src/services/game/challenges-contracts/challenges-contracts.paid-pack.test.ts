// A campaign contract pack unlocked with gems pays gems where the pack has a
// chest; the same pack pays its chest to a player who had it before
// (titantf/titan#1770). Shared setup in challenges-contracts.fixtures.ts.
import { expect, test } from "bun:test";
import {
	ChallengeSetRewardModel,
	InventoryItemModel,
	StoreItemModel,
	UserChallengeModel,
} from "@hype/db";

import { GEMS_FOR_RANDOM_ITEM } from "../../challenges/fixed-rewards";
import {
	A,
	counters,
	dataOf,
	join,
	seedChallenges,
	setupSuite,
	suite,
} from "./challenges-contracts.fixtures";

setupSuite();

/** Finishes the pack (25 gems and a Legendary chest) and returns its bonus. */
async function finishPack(paid: boolean) {
	const userId = await join(A);
	const { set, u1, u2 } = await seedChallenges(userId, A);
	const chest = await StoreItemModel.findOneAndUpdate(
		{ legacyId: 2518 },
		{ $set: { function: "Chest" } }
	).lean();
	await ChallengeSetRewardModel.create({
		itemId: chest?._id,
		quantity: 1,
		setId: set._id,
	});
	if (paid) {
		await UserChallengeModel.updateMany(
			{ userId },
			{ $set: { fixedRewards: true } }
		);
	}
	counters(A, { [`challenge:${u1}`]: 50, [`challenge:${u2}`]: 1000 });
	const out = await suite.sim.flush();
	const bonus = (out.responses[0]?.body?.notices ?? [])
		.filter((n) => n.kind === "challenges.completed")
		.map(
			(n) => dataOf<{ set: { rewards: { quantity?: number }[] } | null }>(n).set
		)
		.find((s) => s !== null);
	return {
		chests: await InventoryItemModel.countDocuments({
			itemId: chest?._id,
			userId,
		}),
		quantities: (bonus?.rewards ?? []).map((r) => r.quantity).sort(),
	};
}

test("a pack unlocked with gems pays gems in place of the chest", async () => {
	expect(await finishPack(true)).toEqual({
		chests: 0,
		quantities: [25 + GEMS_FOR_RANDOM_ITEM.Legendary],
	});
});

test("a pack the player had before still pays the chest", async () => {
	expect(await finishPack(false)).toEqual({ chests: 1, quantities: [1, 25] });
});
