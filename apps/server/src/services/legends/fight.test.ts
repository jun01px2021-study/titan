// The community fight of Defeat the 7 Legends (#775): today's orders are made
// for the front legend, ticks fold into them, a filled order takes 2% off the
// bar and a missed one heals 1%, each once; the vote picks the modifier after
// 24 h; contributor tiers pay once per player when a legend falls.
//
// Run: bun test src/services/legends/fight.test.ts
import {
	beforeAll,
	beforeEach,
	describe,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";
import { legendOrderCodes, rotationTurnAt } from "@hype/contracts/legends-hunt";
import {
	LegendBossModel,
	LegendDamageModel,
	LegendHuntModel,
	LegendNewsModel,
	LegendOrderModel,
	LegendOrderTickModel,
	LegendVoteModel,
	mongoose,
	NotificationModel,
	PostModel,
} from "@hype/db";

import { clearGameDb, setupGameTests } from "../game/testing/setup";
import {
	ensureLegendOrders,
	foldLegendOrderTicks,
	settleLegendOrders,
	settleLegendVotes,
	voteOnLegend,
} from "./fight";
import { requestLegendFold } from "./fold";
import { payLegendTiers } from "./tiers";

setDefaultTimeout(30_000);

const DAY = 86_400_000;
const HOUR = 3_600_000;
const FILLED_KEY_RE = /:filled$/u;
type Id = mongoose.Types.ObjectId;

beforeAll(async () => {
	await setupGameTests([
		"LegendBoss",
		"LegendDamage",
		"LegendDelta",
		"LegendHeal",
		"LegendHunt",
		"LegendLedger",
		"LegendNews",
		"LegendOrder",
		"LegendOrderTick",
		"LegendVote",
		"NewsBot",
		"Post",
	]);
}, 120_000);

beforeEach(async () => {
	await clearGameDb();
});

/**
 * A hunt launched a day and an hour ago: the rotation's target now (#871) and
 * the legend of the slot after it.
 */
async function seed(
	now: number
): Promise<{ front: Id; launchAt: Date; nextSlot: number; slot: number }> {
	const launchAt = new Date(now - DAY - HOUR);
	const hunt = await LegendHuntModel.create({
		endsAt: new Date(now + 10 * DAY),
		launchAt,
		season: 1,
	});
	const boss = (slot: number, wakesAt: number) => ({
		className: "medic",
		hunt: hunt._id,
		maxHealth: 1_000_000,
		name: `Legend ${slot}`,
		robotHealth: 20_000,
		season: 1,
		slot,
		steamId: `7656119800000010${slot}`,
		team: "blu",
		wakesAt: new Date(wakesAt),
	});
	const target = rotationTurnAt(new Date(now), []).slot;
	const [front] = await LegendBossModel.insertMany([
		boss(target, now - HOUR),
		boss((target % 7) + 1, now + DAY),
	]);
	if (!front) {
		throw new Error("no boss");
	}
	return {
		front: front._id,
		launchAt,
		nextSlot: (target % 7) + 1,
		slot: target,
	};
}

async function poolOf(bossId: Id): Promise<number> {
	await requestLegendFold(String(bossId));
	const boss = await LegendBossModel.findById(bossId, { damage: 1 }).lean();
	return boss?.damage ?? 0;
}

describe("orders", () => {
	test("three orders a day; a filled one takes 2% once, a missed one heals 1%", async () => {
		const now = Date.now();
		const { front } = await seed(now);
		expect(await ensureLegendOrders(new Date(now))).toBe(3);
		expect(await ensureLegendOrders(new Date(now))).toBe(3);
		const orders = await LegendOrderModel.find({ bossId: front }).lean();
		const codes = legendOrderCodes(String(front), 1);
		expect(orders.map((o) => o.code).sort()).toEqual([...codes].sort());
		expect(orders.every((o) => o.day === 1 && o.status === "open")).toBe(true);

		// 100 robot kills (one late tick of a legend without orders is dropped)
		await LegendOrderTickModel.insertMany([
			{ amount: 60, bossId: front, code: "robot", day: 1 },
			{ amount: 40, bossId: front, code: "robot", day: 1 },
			{
				amount: 5,
				bossId: new mongoose.Types.ObjectId(),
				code: "robot",
				day: 1,
			},
		]);
		expect(await foldLegendOrderTicks()).toBe(3);
		expect(await LegendOrderTickModel.countDocuments()).toBe(0);
		expect(await settleLegendOrders(new Date(now))).toEqual({
			filled: 1,
			missed: 0,
		});
		expect(await settleLegendOrders(new Date(now))).toEqual({
			filled: 0,
			missed: 0,
		});
		expect(await poolOf(front)).toBe(20_000);
		expect(await LegendNewsModel.countDocuments({ key: FILLED_KEY_RE })).toBe(
			1
		);

		// The day ends with the other two short of their goals.
		const later = new Date(now + DAY);
		expect(await settleLegendOrders(later)).toEqual({ filled: 0, missed: 2 });
		expect(await poolOf(front)).toBe(0);
		const statuses = await LegendOrderModel.find({ bossId: front })
			.lean()
			.then((rows) => rows.map((r) => r.status).sort());
		expect(statuses).toEqual(["filled", "missed", "missed"]);
		// Filled and missed orders both reach the site feed, once each, and so
		// does the heal of each missed order (#1002). On a sabotage day (picked
		// from the random boss id) the sabotage posts come too, so the heals are
		// picked out by their own words.
		const titles = await PostModel.find({ kind: "news" })
			.lean()
			.then((rows) =>
				rows
					.map((r) => {
						const payload = r.payload as { title?: string } | undefined;
						return String(payload?.title).split(" against")[0] ?? "";
					})
					.sort()
			);
		expect(titles.filter((t) => t.startsWith("Order "))).toEqual([
			"Order filled",
			"Order missed",
			"Order missed",
		]);
		const heals = titles.filter((t) => t.includes(" healed "));
		expect(heals).toHaveLength(2);
		expect(
			heals.every((t) => t.includes(" healed 10,000 HP: missed order ("))
		).toBe(true);
	});

	test("an order of a legend that fell closes without a heal", async () => {
		const now = Date.now();
		const { front } = await seed(now);
		await ensureLegendOrders(new Date(now));
		await LegendBossModel.updateOne(
			{ _id: front },
			{ $set: { beatenAt: new Date(now), damage: 1_000_000 } }
		);
		expect(await settleLegendOrders(new Date(now + DAY))).toEqual({
			filled: 0,
			missed: 0,
		});
		const statuses = await LegendOrderModel.find({ bossId: front })
			.lean()
			.then((rows) => rows.map((r) => r.status));
		expect(statuses).toEqual(["closed", "closed", "closed"]);
	});
});

describe("vote", () => {
	test("open for 24 h from the wake, one vote per account, then the winner holds", async () => {
		const now = Date.now();
		const { front, nextSlot, slot } = await seed(now);
		const a = new mongoose.Types.ObjectId();
		const b = new mongoose.Types.ObjectId();
		const c = new mongoose.Types.ObjectId();
		await voteOnLegend(a, { choice: "rally", slot }, new Date(now));
		await voteOnLegend(a, { choice: "bounty", slot }, new Date(now));
		await voteOnLegend(b, { choice: "bounty", slot }, new Date(now));
		await voteOnLegend(c, { choice: "rally", slot }, new Date(now));
		expect(await LegendVoteModel.countDocuments({ bossId: front })).toBe(3);
		// Every legend is awake in the rotation (#871): one whose roster wake
		// is still ahead takes votes too, until a day after that wake.
		await voteOnLegend(a, { choice: "rally", slot: nextSlot }, new Date(now));
		expect(await LegendVoteModel.countDocuments({ userId: a })).toBe(2);

		expect(await settleLegendVotes(new Date(now))).toBe(0);
		const closed = new Date(now + DAY);
		expect(await settleLegendVotes(closed)).toBe(1);
		expect(await settleLegendVotes(closed)).toBe(0);
		const boss = await LegendBossModel.findById(front, { modifier: 1 }).lean();
		expect(boss?.modifier).toBe("bounty");
		await expect(
			voteOnLegend(c, { choice: "rally", slot }, closed)
		).rejects.toMatchObject({ code: "LEGENDS_VOTE_CLOSED" });
	});
});

describe("contributor tiers", () => {
	test("pay once per player when the legend falls", async () => {
		const now = Date.now();
		const { front } = await seed(now);
		const low = new mongoose.Types.ObjectId();
		const silver = new mongoose.Types.ObjectId();
		await LegendDamageModel.insertMany([
			{ bossId: front, damage: 900, steamId: "76561198000000201", userId: low },
			{
				bossId: front,
				damage: 12_000,
				steamId: "76561198000000202",
				userId: silver,
			},
		]);
		expect(await payLegendTiers(new Date(now))).toBe(0);
		await LegendBossModel.updateOne(
			{ _id: front },
			{ $set: { beatenAt: new Date(now) } }
		);
		expect(await payLegendTiers(new Date(now))).toBe(1);
		expect(await payLegendTiers(new Date(now))).toBe(0);
		const rows = await LegendDamageModel.find({ bossId: front })
			.sort({ damage: 1 })
			.lean();
		expect(rows.map((r) => r.tier ?? null)).toEqual([null, "silver"]);
		expect(
			await NotificationModel.countDocuments({ type: "legends.tier" })
		).toBe(1);
		expect(
			await NotificationModel.countDocuments({ recipientId: silver })
		).toBe(1);
	});
});
