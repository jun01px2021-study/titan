// Santa Hat 2026 moves to the Smissmas 2026 pack (#1751): who had finished the
// pack gets it once, nobody gets a second one, the campaign that counted
// contracts goes off, and a second run changes nothing. A pack finished in the
// game: ../game/challenges-contracts/season-pack.test.ts.
import { beforeEach, describe, expect, test } from "bun:test";
import { siteItemLegacyId } from "@hype/contracts/site-items";
import {
	ChallengeCategoryModel,
	ChallengeModel,
	ChallengeSetModel,
	ChallengeSetRewardModel,
	ContractModel,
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
import {
	OLD_SANTA_HAT_KEY,
	resetSantaHatToPackMemo,
	santaHatToPack,
} from "./santa-hat-to-pack";
import { ensureSeasonPack, SMISSMAS_2026 } from "./season-pack";

setupTestDb("santa-hat-to-pack");

type Id = mongoose.Types.ObjectId;

const SANTA = "hat-santa-2026";
const NOW = new Date(Date.UTC(2026, 11, 25, 12));
const NOTHING = { failed: 0, paid: 0, switchedOff: false, untagged: 0 };

let setId: Id;

/** The pack as it is live: made before the hat was its reward. */
beforeEach(async () => {
	await clearTestDatabase();
	resetSantaHatToPackMemo();
	await ensureSiteItems();
	await LawModuleModel.insertMany(
		SMISSMAS_2026.challenges.map((c) => ({ code: c.module }))
	);
	const made = await ensureSeasonPack(
		{ ...SMISSMAS_2026, description: "Without the hat.", rewards: [] },
		NOW
	);
	expect(made.created).toBe(true);
	setId = (await packOf(SMISSMAS_2026.key))?._id as Id;
	const category = await ChallengeCategoryModel.create({ name: "Old" });
	await ChallengeSetModel.create({
		categoryId: category._id,
		enabled: true,
		name: "Smissmas 2026: Santa Hat",
		seasonKey: OLD_SANTA_HAT_KEY,
	});
});

const packOf = (seasonKey: string) =>
	ChallengeSetModel.findOne({ seasonKey }).lean();

const hat = async () => {
	const doc = await StoreItemModel.findOne({
		legacyId: siteItemLegacyId({ id: SANTA, source: "flair" }),
	}).lean();
	if (!doc) {
		throw new Error("the hat is not in the catalogue");
	}
	return doc;
};

/** A player with the first `finished` goals of the pack done. */
async function player(finished: number) {
	const userId = (await makeUser()) as Id;
	const steamId = (await profileOf(userId))?.steamId ?? "";
	const goals = await ChallengeModel.find({ setId }).lean();
	await UserChallengeModel.insertMany(
		goals.map((goal, i) => ({
			challengeId: goal._id,
			completedAt: i < finished ? NOW : null,
			setId,
			status: i < finished ? ("completed" as const) : ("active" as const),
			steamId,
			userId,
		}))
	);
	return { steamId, userId };
}

type Player = Awaited<ReturnType<typeof player>>;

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

describe("Santa Hat 2026 in the Smissmas pack", () => {
	test("the jobs do it, and none counts or tags contracts any more", () => {
		expect(CODE_PACKS.map((pack) => pack.key)).not.toContain(OLD_SANTA_HAT_KEY);
		const names = challengesJobs.map((entry) => entry.name);
		expect(names).toContain("challenges-santa-hat-to-pack");
		expect(names).not.toContain("contracts-ensure-season-tag");
		expect(names).not.toContain("challenges-sync-turn-in-goals");
	});

	test("the pack shows the hat, and the old campaign is off", async () => {
		expect(await santaHatToPack(NOW)).toEqual({
			...NOTHING,
			switchedOff: true,
		});
		expect(await packOf(SMISSMAS_2026.key)).toMatchObject({
			description: SMISSMAS_2026.description,
			enabled: true,
			plusMonths: 12,
		});
		const rewards = await ChallengeSetRewardModel.find({ setId }).lean();
		expect(rewards).toHaveLength(1);
		expect(rewards[0]).toMatchObject({
			itemId: (await hat())._id,
			quantity: 1,
		});
		expect((await packOf(OLD_SANTA_HAT_KEY))?.enabled).toBe(false);
	});

	test("who had finished the pack gets one hat and one message", async () => {
		const [all, most] = [await player(5), await player(4)];
		expect(await santaHatToPack(NOW)).toMatchObject({ failed: 0, paid: 1 });
		await itemiseFlairUnlocks();
		expect(await hats(all)).toBe(1);
		expect(await news(all)).toBe(1);
		expect(await hats(most)).toBe(0);
		expect(await news(most)).toBe(0);
	});

	test("who has the hat keeps it and gets no second one", async () => {
		const p = await player(5);
		await FlairUnlockModel.create({
			itemId: SANTA,
			source: "contract",
			steamId: p.steamId,
		});
		await itemiseFlairUnlocks();
		expect(await hats(p)).toBe(1);
		expect(await santaHatToPack(NOW)).toMatchObject({ failed: 0, paid: 0 });
		await itemiseFlairUnlocks();
		expect(await hats(p)).toBe(1);
		expect(await news(p)).toBe(1);
	});

	test("runs again until nothing is left, then never", async () => {
		const first = await player(5);
		expect(await santaHatToPack(NOW)).toMatchObject({ paid: 1 });
		// Finished on a server of the release before, which paid no hat.
		const late = await player(5);
		expect(await santaHatToPack(NOW)).toEqual({ ...NOTHING, paid: 1 });
		expect(await santaHatToPack(NOW)).toEqual(NOTHING);
		expect(await santaHatToPack(NOW)).toBeNull();
		resetSantaHatToPackMemo();
		expect(await santaHatToPack(NOW)).toBeNull();
		expect([await hats(first), await hats(late)]).toEqual([1, 1]);
		expect(await ChallengeSetRewardModel.countDocuments({ setId })).toBe(1);
	});

	test("two servers at once give one hat", async () => {
		const p = await player(5);
		await Promise.all([santaHatToPack(NOW), santaHatToPack(NOW)]);
		expect(await hats(p)).toBe(1);
		expect(await ChallengeSetRewardModel.countDocuments({ setId })).toBe(1);
	});

	test("contracts lose their season tag", async () => {
		const { _id } = await ContractModel.create({ name: "Quick Feet" });
		await ContractModel.collection.updateOne(
			{ _id },
			{ $set: { season: "christmas-2026" } }
		);
		expect(await santaHatToPack(NOW)).toMatchObject({ untagged: 1 });
		expect(await ContractModel.collection.findOne({ _id })).not.toHaveProperty(
			"season"
		);
	});

	test("without the pack there is nothing to do", async () => {
		await ChallengeSetModel.deleteMany({});
		expect(await santaHatToPack(NOW)).toBeNull();
		await ensureSeasonPack(SMISSMAS_2026, NOW);
		expect(await ChallengeSetRewardModel.countDocuments({})).toBe(1);
	});
});

test("a campaign can give a season look, and nothing else can", async () => {
	const { _id, name } = await hat();
	const reward = [{ itemId: String(_id), quantity: 1 }];
	expect(await assertRewardItems(reward, { seasonLooks: true })).toHaveLength(
		1
	);
	await expect(assertRewardItems(reward)).rejects.toThrow();
	expect(await searchRewardItems(name, { seasonLooks: true })).toHaveLength(1);
	expect(await searchRewardItems(name)).toHaveLength(0);
});
