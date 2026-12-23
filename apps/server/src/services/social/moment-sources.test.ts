// The events that write a player's big moments into the feed (issue #755),
// each run through its own service: career XP, item grants, coinflips and the
// jackpot, and the battle pass. Rebirths, titles and guilds are tested in their
// own suites (rebirth.test.ts, titles/award.test.ts, guilds-home-feed.test.ts).
import { beforeEach, describe, expect, test } from "bun:test";

import { UNUSUAL_EFFECTS } from "@hype/contracts/unusual-effect-list";
import {
	BattlepassProgressModel,
	BattlepassRewardModel,
	CampaignModel,
	ItemDropModel,
	JackpotModel,
	mongoose,
	PostModel,
	ProfileModel,
	StoreItemModel,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import {
	clearCollections,
	makeUser,
	setupTestDb,
	type TestUser,
} from "../casino/test-helpers";
import { createCoinflip, joinCoinflip } from "../coinflip/coinflips";
import {
	depositToJackpot,
	drawDueRounds,
	ensureCurrentRound,
} from "../coinflip/jackpot";
import { clearInventory, makeStakeItems } from "../coinflip/stake-test-helpers";
import { raiseCareerXp } from "../core/career-xp";
import { xpForLevel } from "../core/level";
import type { EventCtx } from "../game/core/registry";
import { grantBattlepassXp } from "../game/quests-law/battlepass";
import { recordDrops } from "../inventory/item-drops";
import { loadPostItems } from "./post-items";

setupTestDb("moment_sources");
beforeEach(async () => {
	await clearCollections();
	await clearInventory();
	await Promise.all([ItemDropModel.deleteMany({}), PostModel.deleteMany({})]);
});

const moments = async () =>
	(await PostModel.find({}).lean()).map(({ authorId, kind, payload }) => ({
		by: String(authorId),
		kind: String(kind),
		payload,
	}));

describe("career XP", () => {
	const raise = (user: TestUser, xp: number) =>
		withTransaction((session) =>
			raiseCareerXp({
				line: { reason: "test" },
				milliXp: xp * 1000,
				session,
				userId: user.userId,
			})
		);

	test("a milestone level is posted, the levels between are not", async () => {
		const user = await makeUser();
		await raise(user, xpForLevel(9));
		expect(await moments()).toEqual([]);
		await raise(user, xpForLevel(10) - xpForLevel(9));
		await raise(user, 1000);
		expect(await moments()).toEqual([
			{
				by: user.id,
				kind: "level_up",
				payload: { level: 10, rebirths: 0 },
			},
		]);
	});

	test("a level reached before is never posted", async () => {
		const user = await makeUser();
		await ProfileModel.updateOne(
			{ userId: user.userId },
			{ $set: { score: xpForLevel(60) } }
		);
		await raise(user, 1000);
		expect(await moments()).toEqual([]);
	});
});

describe("item grants", () => {
	const grant = async (
		user: TestUser,
		origin: "chest" | "drop" | "shop",
		qualities: string[]
	) => {
		const defs = await StoreItemModel.insertMany(
			qualities.map((quality, i) => ({
				name: `Find ${i}`,
				price: 100,
				quality,
			}))
		);
		await withTransaction((session) =>
			recordDrops(
				defs.map((def) => ({
					itemId: def._id,
					quantity: 1,
					serials: [],
					steamId: user.steamId,
					userId: user.id,
				})),
				{ origin },
				session
			)
		);
	};

	test("a Legendary find is posted, common ones and purchases are not", async () => {
		const user = await makeUser();
		await grant(user, "shop", ["Legendary"]);
		await grant(user, "drop", ["Common", "Rare"]);
		expect(await moments()).toEqual([]);
		await grant(user, "chest", ["Common", "Legendary"]);
		expect(await moments()).toEqual([
			{
				by: user.id,
				kind: "rare_drop",
				payload: {
					how: "unbox",
					items: [
						{
							itemId: expect.any(String),
							name: "Find 1",
							quality: "Legendary",
						},
					],
					total: 1,
				},
			},
		]);
	});

	test("copies of one find are one item with a count, for its tile", async () => {
		const user = await makeUser();
		const def = await StoreItemModel.create({
			name: "#ff0000Red Pan",
			price: 100,
			quality: "Legendary",
		});
		const find = (serials: number[]) =>
			withTransaction((session) =>
				recordDrops(
					[
						{
							itemId: def._id,
							quantity: serials.length,
							serials,
							steamId: user.steamId,
							userId: user.id,
						},
					],
					{ origin: "chest" },
					session
				)
			);
		const item = {
			itemId: String(def._id),
			name: "Red Pan",
			quality: "Legendary",
		};
		await find([7]);
		expect((await moments())[0]?.payload).toEqual({
			how: "unbox",
			items: [{ ...item, serial: 7 }],
			total: 1,
		});
		await find([8, 9]);
		const posts = await PostModel.find({}).lean();
		expect(posts[0]?.payload).toEqual({
			how: "unbox",
			items: [{ ...item, count: 3 }],
			total: 3,
		});
		const [tiles] = (await loadPostItems(posts)).values();
		expect(tiles).toMatchObject({
			list: [{ count: 3, id: item.itemId, name: "Red Pan" }],
			more: 0,
		});
	});

	test("an older find shows the one item of its name", async () => {
		const quality = "Legendary";
		const [pan] = await StoreItemModel.insertMany(
			["#ff0000Pan", "Twin", "Twin"].map((name) => ({
				name,
				price: 1,
				quality,
			}))
		);
		const items = ["#ff0000Pan", "Twin", "Gone"].map((name) => ({
			name,
			quality,
		}));
		const payload = { how: "drop", items, total: 3 };
		const [tiles] = (await loadPostItems([{ _id: "post", payload }])).values();
		expect(tiles?.list.map(({ id }) => id)).toEqual([String(pan?._id)]);
		expect(tiles?.list[0]?.name).toBe("Pan");
		expect(tiles?.more).toBe(2);
	});

	test("an Unusual and a kept giant weapon have a post of their own", async () => {
		const user = await makeUser();
		const [effect] = UNUSUAL_EFFECTS;
		const [hat, gun] = await StoreItemModel.insertMany(
			["Team Captain", "Minigun"].map((name) => ({
				name,
				price: 1,
				quality: "Legendary",
			}))
		);
		if (!(effect && hat && gun)) {
			throw new Error("no items");
		}
		const weapon = (source: "giant" | "robot") => ({
			attrs: [],
			classType: 6,
			defindex: 15,
			entityClass: "tf_weapon_minigun",
			slot: 0,
			source,
			title: "Giant Heavy's Minigun",
		});
		const copy = { quantity: 1, steamId: user.steamId, userId: user.id };
		await withTransaction((session) =>
			recordDrops(
				[
					{ ...copy, itemId: hat._id, serials: [], unusual: effect.id },
					{ ...copy, itemId: gun._id, serials: [], weapon: weapon("giant") },
				],
				{ origin: "drop" },
				session
			)
		);
		const posts = new Map(
			(await moments()).map(({ kind, payload }) => [kind, payload])
		);
		expect([...posts.keys()].sort()).toEqual(["unusual_drop", "weapon_kept"]);
		expect(posts.get("unusual_drop")).toMatchObject({
			items: [{ effect: effect.name, name: "Team Captain" }],
			total: 1,
		});
		expect(posts.get("weapon_kept")).toMatchObject({
			items: [{ name: "Giant Heavy's Minigun", source: "giant" }],
			total: 1,
		});
	});

	test("each Unusual copy keeps its effect and its serial", async () => {
		const user = await makeUser();
		const [first, second] = UNUSUAL_EFFECTS;
		const title = await StoreItemModel.create({
			name: "Title: Boss",
			price: 1,
			quality: "Legendary",
		});
		if (!(first && second)) {
			throw new Error("no effects");
		}
		const copy = { itemId: title._id, steamId: user.steamId, userId: user.id };
		await withTransaction((session) =>
			recordDrops(
				[
					{ ...copy, quantity: 1, serials: [7], unusual: first.id },
					{ ...copy, quantity: 2, serials: [8, 9], unusual: second.id },
				],
				{ origin: "chest" },
				session
			)
		);
		const [post] = await moments();
		expect(post?.payload).toMatchObject({
			items: [
				{ effect: first.name, serial: 7 },
				{ effect: second.name, serial: 8 },
				{ effect: second.name, serial: 9 },
			],
			total: 3,
		});
		expect(JSON.stringify(post?.payload)).not.toContain("count");
	});

	test("a private inventory posts no finds", async () => {
		const user = await makeUser();
		await ProfileModel.updateOne(
			{ userId: user.userId },
			{ $set: { "settings.privateInventory": true } }
		);
		await grant(user, "drop", ["Legendary"]);
		expect(await moments()).toEqual([]);
	});
});

describe("casino", () => {
	/** The two stakes, each its own item: no pot here pays the house. */
	const itemRefs = [
		expect.objectContaining({ itemId: expect.any(String) }),
		expect.objectContaining({ itemId: expect.any(String) }),
	];

	const flip = async (cents: number) => {
		const host = await makeUser();
		const joiner = await makeUser();
		const { number } = await createCoinflip(
			host,
			1,
			await makeStakeItems(host, [cents])
		);
		const { won } = await joinCoinflip(
			joiner,
			number,
			await makeStakeItems(joiner, [cents])
		);
		return { number, winner: won ? joiner : host };
	};

	test("a big coinflip is posted for its winner alone, a small one is not", async () => {
		await flip(1000);
		expect(await moments()).toEqual([]);
		const { number, winner } = await flip(5000);
		expect(await moments()).toEqual([
			{
				by: winner.id,
				kind: "coinflip_win",
				payload: {
					itemRefs,
					itemTotal: 2,
					number,
					valueCents: 10_000,
					wins: 1,
				},
			},
		]);
	});

	test("a big jackpot is posted for its winner", async () => {
		const { round } = await ensureCurrentRound();
		const players = [await makeUser(), await makeUser()];
		for (const player of players) {
			// biome-ignore lint/performance/noAwaitInLoops: deposits come one after another
			await depositToJackpot(
				player,
				round,
				await makeStakeItems(player, [4000])
			);
		}
		const open = await JackpotModel.findOne({ round }).lean();
		await drawDueRounds(new Date((open?.drawAt?.getTime() ?? 0) + 1000));
		const ended = await JackpotModel.findOne({ round }).lean();
		expect(await moments()).toEqual([
			{
				by: String(ended?.winnerId),
				kind: "jackpot_win",
				payload: {
					chance: 50,
					itemRefs,
					itemTotal: 2,
					round,
					valueCents: 8000,
					wins: 1,
				},
			},
		]);
	});
});

describe("battle pass", () => {
	test("the last level is posted once, the levels before it are not", async () => {
		await Promise.all([
			BattlepassProgressModel.deleteMany({}),
			BattlepassRewardModel.deleteMany({}),
			CampaignModel.deleteMany({}),
		]);
		const user = await makeUser();
		const now = new Date();
		const campaign = await CampaignModel.create({
			enabled: true,
			endsAt: new Date(now.getTime() + 86_400_000),
			name: "Season 9",
			slug: "season-9",
			startsAt: new Date(now.getTime() - 86_400_000),
		});
		await BattlepassRewardModel.create({
			campaignId: campaign._id,
			itemId: new mongoose.Types.ObjectId(),
			level: 2,
		});
		const grant = () =>
			withTransaction((session) =>
				grantBattlepassXp(
					// The parts of a game event that the grant reads.
					{
						notice: () => undefined,
						occurredAt: now,
						rewards: { grant: () => Promise.resolve({ items: [] }) },
						session,
						touch: () => undefined,
					} as unknown as EventCtx,
					{
						reward: { amount: 100, kind: "battlepassXp" },
						steamId: user.steamId,
						userId: user.userId,
					}
				)
			);
		await grant();
		expect(await moments()).toEqual([]);
		await grant();
		await grant();
		expect(await moments()).toEqual([
			{
				by: user.id,
				kind: "battlepass_done",
				payload: { level: 2, name: "Season 9", slug: "season-9" },
			},
		]);
	});
});
