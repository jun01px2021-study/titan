// Packs unlocked with gems pay no random item (titantf/titan#1770): the page
// shows the fixed rewards before the player pays, and a player who had the
// pack keeps its chests. Against the local replica set (throwaway database).
import {
	beforeEach,
	describe,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";
import {
	ChallengeCategoryModel,
	ChallengeModel,
	ChallengeRewardModel,
	ChallengeSetModel,
	ChallengeSetRewardModel,
	mongoose,
	UserChallengeModel,
} from "@hype/db";

import {
	makeItem,
	makeUser,
	profileOf,
	setupTestDb,
} from "../commerce/test-helpers";
import { GEMS_FOR_RANDOM_ITEM } from "./fixed-rewards";
import { unlockSet } from "./gem-unlock";
import { buildHub } from "./hub";

setDefaultTimeout(60_000);
setupTestDb("fixed_rewards");

const PRICE = 2000;
const DAY = 86_400_000;
const oid = (id: string) => new mongoose.Types.ObjectId(id);

beforeEach(async () => {
	await Promise.all(
		// Through the driver: an append-only model refuses a Mongoose deleteMany.
		Object.values(mongoose.models).map((m) => m.collection.deleteMany({}))
	);
});

/** A pack at a price: 2 Common chests and a hat per goal, 1 Epic chest and 100 gems at the end. */
async function makePack() {
	const [common, epic, gems, hat] = await Promise.all([
		makeItem({ function: "Chest", name: "Chest", price: 0, quality: "Common" }),
		makeItem({ function: "Chest", name: "Chest", price: 0, quality: "Epic" }),
		makeItem({ legacyId: 2303, name: "Gems", price: 0, type: "Display" }),
		makeItem({ name: "Test Hat", price: 0, type: "Miscellaneous" }),
	]);
	const category = await ChallengeCategoryModel.create({
		enabled: true,
		name: "Tour of Destruction",
	});
	const unlockAt = new Date(Date.now() - DAY);
	const set = await ChallengeSetModel.create({
		categoryId: category._id,
		enabled: true,
		gemPrice: PRICE,
		name: "Act I",
		rewardRequirement: 0,
		unlockAt,
	});
	const goal = await ChallengeModel.create({
		name: "Finish the wave",
		points: 10,
		setId: set._id,
		unlockAt,
	});
	await ChallengeRewardModel.create([
		{ challengeId: goal._id, itemId: oid(common), quantity: 2 },
		{ challengeId: goal._id, itemId: oid(hat), quantity: 1 },
	]);
	await ChallengeSetRewardModel.create([
		{ itemId: oid(epic), quantity: 1, setId: set._id },
		{ itemId: oid(gems), quantity: 100, setId: set._id },
	]);
	return { goalId: goal._id, setId: set._id };
}

/** What the Campaign page shows the player: name and number per reward. */
async function shown(userId: mongoose.Types.ObjectId) {
	const [set] = (await buildHub(userId)).categories.flatMap((c) => c.sets);
	const lines = (rewards: { name: string; quantity: number }[] | undefined) =>
		(rewards ?? []).map((r) => `${r.quantity} ${r.name}`).sort();
	return {
		bonus: lines(set?.rewards),
		goal: lines(set?.challenges[0]?.rewards),
		price: set?.gemPrice,
	};
}

const FIXED = {
	bonus: [`${100 + GEMS_FOR_RANDOM_ITEM.Epic} Gems`],
	goal: ["1 Test Hat", `${2 * GEMS_FOR_RANDOM_ITEM.Common} Gems`],
};

describe("a pack unlocked with gems", () => {
	test("shows its fixed rewards before and after the player pays", async () => {
		const userId = await makeUser({ gems: PRICE });
		const { setId } = await makePack();
		expect(await shown(userId)).toEqual({ ...FIXED, price: PRICE });

		const steamId = (await profileOf(userId))?.steamId ?? "";
		await unlockSet({ steamId, userId }, setId, PRICE);
		expect(
			await UserChallengeModel.countDocuments({ fixedRewards: true, userId })
		).toBe(1);
		expect(await shown(userId)).toEqual({ ...FIXED, price: undefined });
	});

	test("a player who had the pack keeps its chests", async () => {
		const userId = await makeUser();
		const { goalId, setId } = await makePack();
		await UserChallengeModel.create({
			challengeId: goalId,
			setId,
			steamId: (await profileOf(userId))?.steamId,
			userId,
		});
		expect(await shown(userId)).toEqual({
			bonus: ["1 Chest", "100 Gems"],
			goal: ["1 Test Hat", "2 Chest"],
			price: undefined,
		});
	});
});
