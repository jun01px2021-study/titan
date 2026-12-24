// Overtime of a community contract (#1970), against the local replica set
// (throwaway database): every stage edge, several stages in one update, a late
// helper, double and parallel runs, points after the week, the multiplier, and
// a week that was over its goal before there was Overtime.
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
	ActivityModel,
	CommunityChallengeContributionModel,
	CommunityChallengeModel,
	CommunityChallengeWeekModel,
	CommunityOvertimeRewardModel,
	GameServerModel,
	InventoryItemModel,
	mongoose,
	NotificationModel,
	ProfileModel,
	RconCommandModel,
	StoreItemModel,
	UserModel,
} from "@hype/db";

import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../../testing/db";
import { CHEST_ITEM_IDS } from "../game/economy/levelup";
import { clearCache } from "../stats/cache";
import {
	communityPartOf,
	completeCommunityChallenge,
	currentCommunityWeek,
} from "./community";
import { communityGoalAdmin, setOvertimeStages } from "./community-goal-admin";
import { runOvertime, syncOvertime } from "./community-overtime";
import { settleCommunityWeeks } from "./community-payout";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const GOAL = 100;
const STAFF = {
	id: new mongoose.Types.ObjectId(),
	name: "Staff",
	steamId: "1",
};

setDefaultTimeout(60_000);

type Id = mongoose.Types.ObjectId;

interface Player {
	steamId: string;
	userId: Id;
}

let nextSteam = 76_561_198_200_000_000n;

async function addPlayer(account: Record<string, unknown> = {}) {
	nextSteam += 1n;
	const player = {
		steamId: String(nextSteam),
		userId: new mongoose.Types.ObjectId(),
	};
	await UserModel.create({
		_id: player.userId,
		email: `${player.steamId}@steam.invalid`,
		name: `user-${player.steamId}`,
		steamId: player.steamId,
		...account,
	});
	await ProfileModel.create({
		name: `user-${player.steamId}`,
		steamId: player.steamId,
		userId: player.userId,
	});
	return player;
}

async function runningWeek(patch: Record<string, unknown> = {}): Promise<Id> {
	const challenge = await CommunityChallengeModel.create({
		name: "Win Waves",
		points: GOAL,
	});
	const now = Date.now();
	const week = await CommunityChallengeWeekModel.create({
		challengeId: challenge._id,
		expiresAt: new Date(now + DAY),
		goal: GOAL,
		progress: 0,
		rewardsByPlace: true,
		startedAt: new Date(now - DAY),
		status: "active",
		week: 328,
		...patch,
	});
	return week._id;
}

/** Points as the servers send them: the player's and the week's together. */
async function help(weekId: Id, player: Player, points: number) {
	await CommunityChallengeContributionModel.updateOne(
		{ steamId: player.steamId, weekId },
		{ $inc: { points }, $set: { userId: player.userId } },
		{ upsert: true }
	);
	await CommunityChallengeWeekModel.updateOne(
		{ _id: weekId },
		{ $inc: { progress: points } }
	);
}

/** The week is over, long enough ago for its payout. */
const endWeek = (weekId: Id) =>
	CommunityChallengeWeekModel.updateOne(
		{ _id: weekId },
		{ $set: { expiresAt: new Date(Date.now() - HOUR) } }
	);

/** The Overtime stages a player was paid for. */
async function stagesOf({ steamId }: Player): Promise<number[]> {
	const rows = await CommunityOvertimeRewardModel.find(
		{ status: "paid", steamId },
		{ stage: 1 }
	)
		.sort({ stage: 1 })
		.lean();
	return rows.map((r) => r.stage);
}

async function chestsOf({ userId }: Player) {
	const items = await StoreItemModel.find(
		{},
		{ legacyId: 1, quality: 1 }
	).lean();
	const counts = await Promise.all(
		items.map(
			async (item) =>
				[
					item.quality,
					await InventoryItemModel.countDocuments({
						itemId: item._id,
						userId,
					}),
				] as const
		)
	);
	return Object.fromEntries(counts);
}

const OVERTIME_LINE = /Overtime/u;
const chatLines = async () =>
	(
		await RconCommandModel.find({ command: OVERTIME_LINE })
			.sort({ _id: 1 })
			.lean()
	).map((r) => r.command);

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
	await StoreItemModel.create([
		{
			legacyId: CHEST_ITEM_IDS.Uncommon,
			name: "Uncommon Chest",
			quality: "uncommon",
			type: "chest",
		},
		{ legacyId: 2516, name: "Rare Chest", quality: "rare", type: "chest" },
		{ legacyId: 2517, name: "Epic Chest", quality: "epic", type: "chest" },
		{
			legacyId: 2518,
			name: "Legendary Chest",
			quality: "legendary",
			type: "chest",
		},
	]);
	await GameServerModel.collection.insertOne({
		enabled: true,
		name: "Test server",
	});
});

describe("Overtime of a community contract", () => {
	test("the goal starts it, and each stage pays at its own edge, once", async () => {
		const weekId = await runningWeek();
		const player = await addPlayer();
		await help(weekId, player, GOAL);
		expect((await completeCommunityChallenge()).completed).toBe(true);
		const view = await currentCommunityWeek();
		expect(view?.overtime).toMatchObject({ points: 0 });
		expect(view?.overtime?.stages.map((s) => s.points)).toEqual([
			50, 100, 150, 200, 300,
		]);
		expect(
			await ActivityModel.countDocuments({
				type: "challenges.community.overtime",
			})
		).toBe(1);
		expect(
			await RconCommandModel.countDocuments({
				command: "sm_community_overtime",
			})
		).toBe(1);

		await help(weekId, player, 49);
		expect(await syncOvertime(weekId)).toEqual({ paid: 0, reached: 0 });
		await help(weekId, player, 1);
		expect(await syncOvertime(weekId)).toEqual({ paid: 1, reached: 1 });
		expect(await syncOvertime(weekId)).toEqual({ paid: 0, reached: 0 });
		expect(await stagesOf(player)).toEqual([1]);
		// The goal's own Legendary chest, and the stage's Uncommon one.
		expect(await chestsOf(player)).toEqual({
			epic: 0,
			legendary: 1,
			rare: 0,
			uncommon: 1,
		});
		expect(
			await NotificationModel.countDocuments({
				title: "Community contract, Overtime stage 1",
			})
		).toBe(1);
		// One line at the start and one for the stage.
		expect(await chatLines()).toHaveLength(2);

		const edges = [
			[49, 1],
			[1, 2],
			[49, 2],
			[1, 3],
			[49, 3],
			[1, 4],
			[99, 4],
			[1, 5],
			[500, 5],
		] as const;
		for (const [points, reached] of edges) {
			// biome-ignore lint/performance/noAwaitInLoops: one edge after the other
			await help(weekId, player, points);
			await syncOvertime(weekId);
			expect((await stagesOf(player)).length).toBe(reached);
		}
		expect(await chestsOf(player)).toEqual({
			epic: 1,
			legendary: 2,
			rare: 2,
			uncommon: 1,
		});
	});

	test("points over the goal in the same update count, with several stages at once", async () => {
		const weekId = await runningWeek();
		const player = await addPlayer();
		const before = await addPlayer();
		await help(weekId, before, 50);
		await help(weekId, player, 50);
		await completeCommunityChallenge();
		await help(weekId, player, 160);
		expect(await syncOvertime(weekId)).toEqual({ paid: 3, reached: 3 });
		expect(await stagesOf(player)).toEqual([1, 2, 3]);
		// Helped before the goal only: the normal reward and no more.
		expect(await stagesOf(before)).toEqual([]);
		// One chat line for the three stages.
		expect(await chatLines()).toHaveLength(2);
		expect(await communityPartOf(String(weekId), player.steamId)).toMatchObject(
			{ overtimePoints: 160, points: 210 }
		);
	});

	test("parallel runs pay a stage once", async () => {
		const weekId = await runningWeek();
		const player = await addPlayer();
		await help(weekId, player, GOAL);
		await completeCommunityChallenge();
		await help(weekId, player, 100);
		await Promise.allSettled([
			syncOvertime(weekId),
			syncOvertime(weekId),
			runOvertime(),
		]);
		await runOvertime();
		expect(await stagesOf(player)).toEqual([1, 2]);
		expect(await chestsOf(player)).toMatchObject({ rare: 1, uncommon: 1 });
	});

	test("a late helper gets the stages when the week ends, and a second run nothing", async () => {
		const weekId = await runningWeek();
		const [early, late, banned, idle] = [
			await addPlayer(),
			await addPlayer(),
			await addPlayer({ banned: true }),
			await addPlayer(),
		];
		await help(weekId, idle, GOAL);
		await completeCommunityChallenge();
		await help(weekId, early, 100);
		await syncOvertime(weekId);
		await help(weekId, late, 1);
		await help(weekId, banned, 5);
		await syncOvertime(weekId);
		expect(await stagesOf(late)).toEqual([]);

		await endWeek(weekId);
		await settleCommunityWeeks();
		expect(await stagesOf(early)).toEqual([1, 2]);
		expect(await stagesOf(late)).toEqual([1, 2]);
		expect(await stagesOf(banned)).toEqual([]);
		expect(await stagesOf(idle)).toEqual([]);
		const chests = await chestsOf(late);
		await settleCommunityWeeks();
		// Also when the week lost its "settled" mark.
		await CommunityChallengeWeekModel.updateOne(
			{ _id: weekId },
			{ $set: { settledAt: null } }
		);
		await settleCommunityWeeks();
		expect(await chestsOf(late)).toEqual(chests);
		expect(await stagesOf(late)).toEqual([1, 2]);
	});

	test("points after the week is paid reach no stage", async () => {
		const weekId = await runningWeek();
		const player = await addPlayer();
		await help(weekId, player, GOAL);
		await completeCommunityChallenge();
		await help(weekId, player, 60);
		await endWeek(weekId);
		await settleCommunityWeeks();
		expect(await stagesOf(player)).toEqual([1]);
		await help(weekId, player, 500);
		await syncOvertime(weekId);
		await settleCommunityWeeks();
		await runOvertime();
		expect(await stagesOf(player)).toEqual([1]);
	});

	test("the week's multiplier counts for the stages too", async () => {
		const weekId = await runningWeek({ rewardMultiplier: 2 });
		const player = await addPlayer();
		await help(weekId, player, GOAL);
		await completeCommunityChallenge();
		await help(weekId, player, 50);
		await syncOvertime(weekId);
		expect(await chestsOf(player)).toMatchObject({
			legendary: 2,
			uncommon: 2,
		});
	});

	test("a week that met its goal before there was Overtime starts at 0 for everyone", async () => {
		const weekId = await runningWeek({
			completedAt: new Date(),
			status: "completed",
		});
		const player = await addPlayer();
		await help(weekId, player, GOAL + 90);
		expect(await runOvertime()).toEqual({ paid: 0, reached: 0, started: true });
		expect((await currentCommunityWeek())?.overtime?.points).toBe(0);
		expect(await communityPartOf(String(weekId), player.steamId)).toMatchObject(
			{ overtimePoints: 0 }
		);
		await help(weekId, player, 50);
		expect(await runOvertime()).toEqual({
			paid: 1,
			reached: 1,
			started: false,
		});
		expect(await stagesOf(player)).toEqual([1]);
	});

	test("staff set the stages of the next weeks, not of the one that runs", async () => {
		await runningWeek({
			overtimeStages: [{ count: 1, share: 50, tier: "uncommon" }],
		});
		const stages = [
			{ count: 1, share: 20, tier: "rare" as const },
			{ count: 2, share: 40, tier: "epic" as const },
		];
		await setOvertimeStages({ reason: "Testing", stages }, STAFF);
		expect((await communityGoalAdmin()).overtime).toEqual({
			current: [{ count: 1, share: 50, tier: "uncommon" }],
			next: stages,
		});
	});
});
