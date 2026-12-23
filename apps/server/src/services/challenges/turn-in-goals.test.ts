// Santa Hat 2026 as the reward of a campaign (#1628): contracts turned in
// before the campaign was made count, the hat comes once, and a campaign
// staff make counts the same way without code. Turning in through the game
// event: ../game/challenges-contracts/challenges-contracts.contracts.test.ts.
import { beforeEach, describe, expect, test } from "bun:test";
import { CHRISTMAS_2026 } from "@hype/contracts/flair-catalog";
import { siteItemLegacyId } from "@hype/contracts/site-items";
import {
	ChallengeCategoryModel,
	ChallengeModel,
	ChallengeSetModel,
	ContractModel,
	ContractRunModel,
	FlairUnlockModel,
	InventoryItemModel,
	LawModuleModel,
	type mongoose,
	NotificationModel,
	StoreItemModel,
	UserChallengeModel,
} from "@hype/db";

import { CODE_PACKS, challengesJobs } from "../../jobs/pkg-challenges";
import { clearTestDatabase } from "../../testing/db";
import { makeUser, profileOf, setupTestDb } from "../commerce/test-helpers";
import { ensureSiteItems } from "../inventory/site-items";
import { itemiseFlairUnlocks } from "../inventory/site-unlocks";
import { assertRewardItems, searchRewardItems } from "./factory-rewards";
import { CONTRACT_TURN_IN, ensureModeModules } from "./mode-modules";
import { SANTA_HAT_PACK } from "./santa-hat-pack";
import { ensureSeasonPack } from "./season-pack";
import { syncTurnInGoals } from "./turn-in-goals";

setupTestDb("turn-in-goals");

type Id = mongoose.Types.ObjectId;

const SANTA = "hat-santa-2026";
const DAY = 86_400_000;
const EARLIER = new Date(Date.UTC(2026, 11, 20, 12));
const NOW = new Date(Date.UTC(2026, 11, 24, 12));

let job: Id;

async function contract(name: string, kind?: "player" | "team"): Promise<Id> {
	const doc = await ContractModel.create({ name, ...(kind ? { kind } : {}) });
	return doc._id as Id;
}

beforeEach(async () => {
	await clearTestDatabase();
	await ensureSiteItems();
	await ensureModeModules();
	job = await contract("Quick Feet");
	expect((await ensureSeasonPack(SANTA_HAT_PACK, NOW)).created).toBe(true);
});

async function player() {
	const userId = (await makeUser()) as Id;
	const steamId = (await profileOf(userId))?.steamId ?? "";
	return { steamId, userId };
}

type Player = Awaited<ReturnType<typeof player>>;

const turnedIn = (
	p: Player,
	runs: number,
	{ at = EARLIER, contractId = job } = {}
) =>
	ContractRunModel.insertMany(
		Array.from({ length: runs }, () => ({
			contractId,
			rewardedAt: at,
			status: "rewarded" as const,
			...p,
		}))
	);

const goalOf = (p: Player) =>
	UserChallengeModel.findOne({ userId: p.userId }).lean();

const hat = async () => {
	const doc = await StoreItemModel.findOne({
		legacyId: siteItemLegacyId({ id: SANTA, source: "flair" }),
	}).lean();
	if (!doc) {
		throw new Error("the hat is not in the catalogue");
	}
	return doc;
};

const hats = async (p: Player) =>
	InventoryItemModel.countDocuments({
		itemId: (await hat())._id,
		userId: p.userId,
	});

const news = (p: Player) =>
	NotificationModel.countDocuments({
		recipientId: p.userId,
		type: "flair.season-reward",
	});

describe("the Santa Hat campaign", () => {
	test("is made and kept up to date by the jobs", () => {
		expect(CODE_PACKS).toContain(SANTA_HAT_PACK);
		const names = challengesJobs.map((entry) => entry.name);
		expect(names).toContain("challenges-ensure-season-pack");
		expect(names).toContain("challenges-sync-turn-in-goals");
	});

	test("runs from the season's first day to its last", async () => {
		const set = await ChallengeSetModel.findOne({
			seasonKey: SANTA_HAT_PACK.key,
		}).lean();
		expect(set).toMatchObject({
			enabled: true,
			expiresAt: new Date(CHRISTMAS_2026.until),
			unlockAt: new Date(CHRISTMAS_2026.from),
		});
	});

	test("carries over contracts turned in before it was made", async () => {
		const p = await player();
		await turnedIn(p, 2);
		expect(await syncTurnInGoals(NOW)).toEqual({ failed: 0, players: 1 });
		expect(await goalOf(p)).toMatchObject({ progress: 2, status: "active" });
		expect(await hats(p)).toBe(0);
		// Nothing new: nothing is written.
		expect(await syncTurnInGoals(NOW)).toEqual({ failed: 0, players: 0 });
	});

	test("gives the hat once to a player who already had enough", async () => {
		const p = await player();
		await turnedIn(p, 6);
		await syncTurnInGoals(NOW);
		await syncTurnInGoals(NOW);
		await itemiseFlairUnlocks();
		expect(await goalOf(p)).toMatchObject({
			progress: 5,
			status: "completed",
		});
		expect(await hats(p)).toBe(1);
		expect(await news(p)).toBe(1);
	});

	test("gives no second hat to a player who has it", async () => {
		const p = await player();
		await turnedIn(p, 5);
		await FlairUnlockModel.create({
			itemId: SANTA,
			source: "contract",
			steamId: p.steamId,
		});
		await itemiseFlairUnlocks();
		expect(await hats(p)).toBe(1);
		await syncTurnInGoals(NOW);
		await itemiseFlairUnlocks();
		expect(await goalOf(p)).toMatchObject({ status: "completed" });
		expect(await hats(p)).toBe(1);
		expect(await news(p)).toBe(1);
	});

	test("counts contracts of the season, not player jobs or team contracts", async () => {
		const p = await player();
		const gone = await contract("Deleted since");
		await turnedIn(p, 1);
		await turnedIn(p, 1, { contractId: gone });
		await ContractModel.deleteOne({ _id: gone });
		await turnedIn(p, 1, { at: new Date(CHRISTMAS_2026.from - 1) });
		await turnedIn(p, 1, { at: new Date(CHRISTMAS_2026.until) });
		await turnedIn(p, 1, { contractId: await contract("Hired", "player") });
		await turnedIn(p, 1, { contractId: await contract("Team", "team") });
		await ContractRunModel.create({
			completedAt: EARLIER,
			contractId: job,
			status: "complete",
			...p,
		});
		await syncTurnInGoals(NOW);
		expect(await goalOf(p)).toMatchObject({ progress: 2, status: "active" });
	});

	test("counts nothing once the season is over", async () => {
		const p = await player();
		await turnedIn(p, 5);
		expect(await syncTurnInGoals(new Date(CHRISTMAS_2026.until))).toEqual({
			failed: 0,
			players: 0,
		});
		expect(await goalOf(p)).toBeNull();
	});
});

describe("a campaign staff make", () => {
	test("with a code counts from the moment the player has it", async () => {
		await ChallengeSetModel.deleteMany({});
		await ChallengeModel.deleteMany({});
		const category = await ChallengeCategoryModel.create({ name: "Events" });
		const module = await LawModuleModel.findOne({
			code: CONTRACT_TURN_IN,
		}).lean();
		const start = new Date(CHRISTMAS_2026.from);
		const set = await ChallengeSetModel.create({
			categoryId: category._id,
			code: "SPRING",
			enabled: true,
			name: "Spring",
			unlockAt: start,
		});
		const goal = await ChallengeModel.create({
			lawModuleId: module?._id,
			name: "Spring cleaning",
			points: 3,
			setId: set._id,
			unlockAt: start,
		});
		const [has, hasNot] = [await player(), await player()];
		await UserChallengeModel.create({
			challengeId: goal._id,
			receivedAt: EARLIER,
			setId: set._id,
			...has,
		});
		await turnedIn(has, 2, { at: new Date(EARLIER.getTime() - DAY) });
		await turnedIn(has, 1, { at: new Date(EARLIER.getTime() + DAY) });
		await turnedIn(hasNot, 3);
		await syncTurnInGoals(NOW);
		expect(await goalOf(has)).toMatchObject({ progress: 1 });
		expect(await goalOf(hasNot)).toBeNull();
	});

	test("can give a season look, and nothing but a campaign can", async () => {
		const { _id, name } = await hat();
		const reward = [{ itemId: String(_id), quantity: 1 }];
		expect(await assertRewardItems(reward, { seasonLooks: true })).toHaveLength(
			1
		);
		await expect(assertRewardItems(reward)).rejects.toThrow();
		expect(await searchRewardItems(name, { seasonLooks: true })).toHaveLength(
			1
		);
		expect(await searchRewardItems(name)).toHaveLength(0);
	});
});
