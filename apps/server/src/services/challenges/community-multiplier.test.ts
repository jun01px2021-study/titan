// The reward multiplier of the community week (#148), against the local
// replica set (throwaway database): one roll per week inside the staff range,
// and what the goal and the places pay from the value stored on the week.
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";
import {
	CONTRACTS_CONFIG_KEY,
	CommunityChallengeContributionModel,
	CommunityChallengeModel,
	CommunityChallengeWeekModel,
	ContractsConfigModel,
	InventoryItemModel,
	mongoose,
	NotificationModel,
	ProfileModel,
	StoreItemModel,
	UserModel,
} from "@hype/db";

import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../../testing/db";
import { clearCache } from "../stats/cache";
import {
	completeCommunityChallenge,
	currentCommunityWeek,
	refreshCommunityChallenge,
} from "./community";
import { rollCommunityMultiplier } from "./community-multiplier";
import { settleCommunityWeeks } from "./community-payout";

const DAY = 86_400_000;
const GOAL = 100;

setDefaultTimeout(60_000);

type Id = mongoose.Types.ObjectId;

/** Staff set the range; `from` and `to` alike make the roll certain. */
const setRange = (from: number, to: number) =>
	ContractsConfigModel.updateOne(
		{ key: CONTRACTS_CONFIG_KEY },
		{ $set: { communityMultiplierMax: to, communityMultiplierMin: from } },
		{ upsert: true }
	);

/** Two accounts with points in the week; the first one leads. */
async function addHelpers(weekId: Id): Promise<Id[]> {
	const helpers = [60, 40].map((points, i) => ({
		points,
		steamId: `7656119820000000${i + 1}`,
		userId: new mongoose.Types.ObjectId(),
	}));
	await UserModel.insertMany(
		helpers.map(({ steamId, userId }) => ({
			_id: userId,
			email: `${steamId}@steam.invalid`,
			name: `user-${steamId}`,
			steamId,
		}))
	);
	await ProfileModel.insertMany(
		helpers.map(({ steamId, userId }) => ({
			name: `user-${steamId}`,
			steamId,
			userId,
		}))
	);
	await CommunityChallengeContributionModel.insertMany(
		helpers.map((h) => ({ ...h, weekId }))
	);
	return helpers.map((h) => h.userId);
}

/** The running week with its goal met by two helpers. */
async function metWeek(): Promise<{ id: Id; users: Id[] }> {
	await refreshCommunityChallenge();
	const week = await CommunityChallengeWeekModel.findOne().orFail().lean();
	const users = await addHelpers(week._id);
	await CommunityChallengeWeekModel.updateOne(
		{ _id: week._id },
		{ $set: { progress: GOAL } }
	);
	return { id: week._id, users };
}

const endWeek = (id: Id) =>
	CommunityChallengeWeekModel.updateOne(
		{ _id: id },
		{ $set: { expiresAt: new Date(Date.now() - DAY) } }
	);

/** Chests by legacy id and gems of one account. */
async function got(userId: Id | undefined) {
	const [items, rows, profile] = await Promise.all([
		StoreItemModel.find({}, { legacyId: 1 }).lean(),
		InventoryItemModel.find({ userId }, { itemId: 1 }).lean(),
		ProfileModel.findOne({ userId }).lean(),
	]);
	const chests: Record<number, number> = {};
	for (const row of rows) {
		const item = items.find((i) => String(i._id) === String(row.itemId));
		const legacyId = Number(item?.legacyId);
		chests[legacyId] = (chests[legacyId] ?? 0) + 1;
	}
	return { chests, gems: profile?.gems ?? 0 };
}

beforeAll(async () => {
	await mongoose.connect(SERVER_TEST_DB_URL);
	await resetTestDatabase();
	await Promise.all(
		Object.values(mongoose.models).map((m) =>
			m.createCollection().then(() => m.syncIndexes())
		)
	);
});

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
});

beforeEach(async () => {
	await Promise.all(
		// Through the driver: an append-only model refuses a Mongoose deleteMany.
		Object.values(mongoose.models).map((m) => m.collection.deleteMany({}))
	);
	clearCache("seasons:");
	await CommunityChallengeModel.create({ name: "Damage Tanks", points: GOAL });
	await StoreItemModel.create(
		(["Uncommon", "Rare", "Epic", "Legendary"] as const).map((name, i) => ({
			legacyId: 2515 + i,
			name: `${name} Chest`,
			quality: name.toLowerCase(),
			type: "chest",
		}))
	);
});

describe("the roll", () => {
	test("lands on every step of the range and nowhere else", () => {
		const seen = new Set<number>();
		for (let i = 0; i < 500; i += 1) {
			seen.add(
				rollCommunityMultiplier({
					communityMultiplierMax: 2.5,
					communityMultiplierMin: 1,
				})
			);
		}
		expect([...seen].sort((a, b) => a - b)).toEqual([1, 1.5, 2, 2.5]);
	});

	test("a range of one value always gives it", () => {
		expect(
			rollCommunityMultiplier({
				communityMultiplierMax: 2,
				communityMultiplierMin: 2,
			})
		).toBe(2);
	});

	test("is stored once, however often the refresh job runs", async () => {
		await setRange(2, 2);
		await Promise.all([
			refreshCommunityChallenge(),
			refreshCommunityChallenge(),
		]);
		await setRange(3, 3);
		expect((await refreshCommunityChallenge()).created).toBe(false);
		const weeks = await CommunityChallengeWeekModel.find().lean();
		expect(weeks.map((w) => w.rewardMultiplier)).toEqual([2]);
		expect((await currentCommunityWeek())?.rewardMultiplier).toBe(2);
	});
});

describe("the payout", () => {
	test("x1.5 pays the goal and the places in whole chests, once", async () => {
		await setRange(1.5, 1.5);
		const { id, users } = await metWeek();
		// A later change of the setting is for the next week.
		await setRange(3, 3);
		expect((await completeCommunityChallenge()).completed).toBe(true);
		expect((await completeCommunityChallenge()).completed).toBe(false);
		for (const user of users) {
			// biome-ignore lint/performance/noAwaitInLoops: two players
			expect(await got(user)).toEqual({
				chests: { 2517: 1, 2518: 1 },
				gems: 0,
			});
		}
		// One notification each, not one per chest.
		expect(
			await NotificationModel.countDocuments({
				type: "challenges.community.reward",
			})
		).toBe(2);

		await endWeek(id);
		await settleCommunityWeeks();
		await settleCommunityWeeks();
		for (const user of users) {
			// Places 1 and 2: 3 Legendary chests and 1,000 gems, times 1.5.
			// biome-ignore lint/performance/noAwaitInLoops: two players
			expect(await got(user)).toEqual({
				chests: { 2517: 3, 2518: 3 },
				gems: 1500,
			});
		}
	});

	test("a week without the field pays x1", async () => {
		await setRange(3, 3);
		const { id, users } = await metWeek();
		await CommunityChallengeWeekModel.collection.updateOne(
			{ _id: id },
			{ $unset: { rewardMultiplier: "" } }
		);
		expect((await currentCommunityWeek())?.rewardMultiplier).toBe(1);
		await completeCommunityChallenge();
		await endWeek(id);
		await settleCommunityWeeks();
		expect(await got(users[0])).toEqual({
			chests: { 2518: 3 },
			gems: 1000,
		});
	});
});
