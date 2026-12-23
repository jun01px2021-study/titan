// The one-time top-up of legend loot (#1779, ./loot-topup.ts): the players of
// legends that fell on the old amounts get the difference to the amounts by
// damage place, once, with nothing taken back; a legend paid on the new
// amounts gets nothing.
//
// Run: bun test src/services/legends/loot-topup.test.ts
import {
	beforeAll,
	beforeEach,
	describe,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";
import { legendLootCredits } from "@hype/contracts/legends-loot";
import {
	InventoryItemModel,
	ItemDropModel,
	LegendBossModel,
	LegendDamageModel,
	LegendHuntModel,
	LegendLootModel,
	LegendLootRunModel,
	mongoose,
	NotificationModel,
	PostModel,
	ProfileModel,
	StoreItemModel,
} from "@hype/db";

import { clearGameDb, setupGameTests } from "../game/testing/setup";
import { series3CardId } from "../inventory/card-series";
import { LEGEND_LOOT_TOPUP, payDefeatLoot } from "./loot-grant";
import { LOOT_CRATES, seededRng } from "./loot-roll";
import { LOOT_TOPUP_ID, topUpDefeatLootOnce, topupRolls } from "./loot-topup";

setDefaultTimeout(30_000);

const DAY = 86_400_000;
const OLD_SHARE = 400;

type Id = mongoose.Types.ObjectId;

beforeAll(async () => {
	await setupGameTests([
		"InventoryItem",
		"LegendBoss",
		"LegendDamage",
		"LegendHunt",
		"LegendLoot",
		"LegendLootRun",
		"StoreItem",
	]);
}, 120_000);

beforeEach(async () => {
	await clearGameDb();
	await mongoose.connection.collection("data_migrations").deleteMany({});
	for (const [quality, legacyId] of Object.entries(LOOT_CRATES)) {
		// biome-ignore lint/performance/noAwaitInLoops: four chests in a test
		await StoreItemModel.create({
			legacyId,
			name: "Chest",
			price: 0,
			quality,
			type: "Miscellaneous",
		});
	}
	for (const slot of [3, 4]) {
		// biome-ignore lint/performance/noAwaitInLoops: two cards in a test
		await StoreItemModel.create({
			legacyId: series3CardId(slot),
			name: `Trading Card: Legend ${slot}`,
			price: 0,
			quality: "Legendary",
			type: "Trading Card",
		});
	}
});

async function player(n: number) {
	const userId = new mongoose.Types.ObjectId();
	const steamId = String(76_561_198_000_030_000n + BigInt(n));
	await ProfileModel.create({ name: `hitter-${n}`, steamId, userId });
	return { steamId, userId };
}
type Player = Awaited<ReturnType<typeof player>>;

/** Legends III and IV, both beaten; `winner` landed the final blow on III. */
async function fallenLegends(winner: Player): Promise<[Id, Id]> {
	const now = Date.now();
	const hunt = await LegendHuntModel.create({
		endsAt: new Date(now + 10 * DAY),
		launchAt: new Date(now - 5 * DAY),
		season: 1,
	});
	const make = async (slot: number, steamId: string | null) => {
		const boss = await LegendBossModel.create({
			beatenAt: new Date(now),
			className: "medic",
			damage: 1_000_000,
			finalBlow: steamId ? { steamId } : null,
			hunt: hunt._id,
			maxHealth: 1_000_000,
			name: `Legend ${slot}`,
			robotHealth: 20_000,
			season: 1,
			slot,
			steamId: `7656119800000010${slot}`,
			team: "red",
			wakesAt: new Date(now - 4 * DAY),
		});
		return boss._id;
	};
	return [await make(3, winner.steamId), await make(4, null)];
}

/** The row an old payout left: a small credits share and one roll. */
const oldRow = (
	bossId: Id,
	slot: number,
	rank: number,
	who: Player,
	damage: number
) =>
	LegendLootModel.create({
		bossId,
		capKey: "defeat",
		damage,
		day: "2026-12-22",
		drops: [
			{ amount: OLD_SHARE, kind: "credits", name: "4.00 credits" },
			{ amount: 60, kind: "gems", name: "60 gems" },
		],
		life: "defeat",
		moment: "defeat",
		rank,
		season: 1,
		seed: "old",
		slot,
		...who,
	});

const markDone = (bossId: Id) =>
	LegendLootRunModel.create({ bossId, doneAt: new Date() });

const creditsOf = async ({ userId }: Player) =>
	(await ProfileModel.findOne({ userId }).lean())?.credits ?? 0;

const topupRow = (bossId: Id, { steamId }: Player) =>
	LegendLootModel.findOne({ bossId, life: LEGEND_LOOT_TOPUP, steamId }).lean();

describe("topUpDefeatLootOnce", () => {
	test("pays the difference once, with the crate and the missing rolls", async () => {
		const first = await player(1);
		const last = await player(2);
		const [three, four] = await fallenLegends(last);
		await oldRow(three, 3, 1, first, 600_000);
		await oldRow(three, 3, 11, last, 12_000);
		await oldRow(four, 4, 2, first, 300_000);
		await Promise.all([markDone(three), markDone(four)]);

		const report = await topUpDefeatLootOnce();
		expect(report).toMatchObject({ done: true, failed: 0, paid: 3 });

		const top = await topupRow(three, first);
		expect(top?.capKey).toBe(LEGEND_LOOT_TOPUP);
		expect(top?.rank).toBe(1);
		// Credits, the crate, the card and all three rolls: gems are not one.
		expect(top?.drops).toHaveLength(6);
		expect(top?.drops.filter((d) => d.kind === "card")).toHaveLength(1);
		expect(top?.drops.map((drop) => drop.amount)).toContain(
			legendLootCredits(3, 1, 600_000) - OLD_SHARE
		);
		expect(
			top?.drops.some((d) => d.kind === "crate" && d.quality === "Legendary")
		).toBe(true);
		// Outside the places: credits, with the final blow in them, and the card.
		const rest = await topupRow(three, last);
		const owed = legendLootCredits(3, 11, 12_000) + 10_000 - OLD_SHARE;
		expect(rest?.drops.map((drop) => drop.kind).sort()).toEqual([
			"card",
			"credits",
		]);
		expect(rest?.drops.map((drop) => drop.amount)).toContain(owed);
		expect(await creditsOf(last)).toBe(owed);
		// The card everyone gets is on the drops feed, and no feed post (#1796).
		const { userId } = last;
		expect(await ItemDropModel.countDocuments({ userId })).toBe(1);
		expect(await PostModel.countDocuments({ authorId: userId })).toBe(0);
		expect(
			await InventoryItemModel.countDocuments({ userId: first.userId })
		).toBeGreaterThanOrEqual(2);
		expect(
			await NotificationModel.countDocuments({ type: "legends.loot" })
		).toBe(3);

		// The marker stops it; without the marker the rows do.
		const before = await creditsOf(first);
		expect(await topUpDefeatLootOnce()).toBeNull();
		await mongoose.connection
			.collection<{ _id: string }>("data_migrations")
			.deleteOne({ _id: LOOT_TOPUP_ID });
		expect(await topUpDefeatLootOnce()).toMatchObject({ credits: 0, paid: 0 });
		expect(await creditsOf(first)).toBe(before);
		expect(
			await LegendLootModel.countDocuments({ life: LEGEND_LOOT_TOPUP })
		).toBe(3);
	});

	test("two runs at once pay everyone once", async () => {
		const who = await player(3);
		const [three, four] = await fallenLegends(who);
		await oldRow(three, 3, 4, who, 90_000);
		await oldRow(four, 4, 4, who, 90_000);
		await Promise.all([markDone(three), markDone(four)]);
		await Promise.all([topUpDefeatLootOnce(), topUpDefeatLootOnce()]);
		await topUpDefeatLootOnce();
		const rows = await LegendLootModel.find({ life: LEGEND_LOOT_TOPUP }).lean();
		expect(rows).toHaveLength(2);
		const paid = rows
			.flatMap((row) => row.drops)
			.reduce(
				(sum, d) => sum + (d.kind === "credits" ? (d.amount ?? 0) : 0),
				0
			);
		expect(await creditsOf(who)).toBe(paid);
	});

	test("waits until every fallen legend paid its own loot", async () => {
		const who = await player(4);
		const [three] = await fallenLegends(who);
		await oldRow(three, 3, 1, who, 500_000);
		await markDone(three);
		expect(await topUpDefeatLootOnce()).toBeNull();
		expect(await topupRow(three, who)).toBeNull();
	});

	test("a legend paid on the new amounts gets nothing more", async () => {
		const who = await player(5);
		const [three, four] = await fallenLegends(who);
		await LegendDamageModel.create({ bossId: three, damage: 400_000, ...who });
		await LegendDamageModel.create({ bossId: four, damage: 400_000, ...who });
		expect((await payDefeatLoot(three)).paid).toBe(1);
		expect((await payDefeatLoot(four)).paid).toBe(1);
		const before = await creditsOf(who);
		expect(before).toBeGreaterThanOrEqual(
			legendLootCredits(3, 1, 400_000) + 10_000
		);
		expect(await topUpDefeatLootOnce()).toMatchObject({ done: true, paid: 0 });
		expect(await creditsOf(who)).toBe(before);
	});
});

describe("topupRolls", () => {
	const drop = (kind: "card" | "credits" | "gems" | "item") => ({
		amount: kind === "credits" ? OLD_SHARE : null,
		inventoryId: null,
		itemId: null,
		kind,
		name: kind,
		quality: null,
	});
	const kinds = (rank: number, ...rolled: Parameters<typeof drop>[0][]) =>
		topupRolls(
			4,
			{
				damage: 50_000,
				drops: [drop("credits"), ...rolled.map(drop)],
				luck: 0.75,
				rank,
			},
			false,
			seededRng("a")
		)?.map((d) => d.kind);

	test("an item they rolled counts as one of the place's rolls", () => {
		expect(kinds(1, "item")).toHaveLength(5);
		expect(kinds(1, "item")?.slice(0, 4)).toEqual([
			"credits",
			"crate",
			"card",
			"item",
		]);
		expect(kinds(3, "item")).toHaveLength(4);
		expect(kinds(10, "item")).toHaveLength(4);
		expect(kinds(11, "item")).toEqual(["credits", "card"]);
	});

	test("the card counts as no roll, and nobody gets a second one", () => {
		expect(kinds(1, "card")).toHaveLength(5);
		expect(kinds(1, "card")).not.toContain("card");
		expect(kinds(11, "card")).toHaveLength(2);
		expect(kinds(11, "card")).not.toContain("card");
	});

	test("credits and gems count for everyone after #10 only", () => {
		expect(kinds(10, "gems")).toHaveLength(5);
		expect(kinds(10, "credits")).toHaveLength(5);
		expect(kinds(11, "gems")).toEqual(["credits", "card"]);
	});

	test("a payout on the new amounts is owed nothing", () => {
		expect(kinds(11, "card", "gems")).toBeUndefined();
	});
});
