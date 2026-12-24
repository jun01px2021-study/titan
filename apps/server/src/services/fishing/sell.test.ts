// Selling against a real replica set: a catch sells once, inside the one weekly
// cap all arcade games share, and what the cap does not pay stays in the basket.
import { beforeEach, describe, expect, test } from "bun:test";
import { ARCADE_PLAY_RULES } from "@hype/contracts/arcade-play";
import { FARM_RULES } from "@hype/contracts/farm-catalog";
import { FarmWeekModel, FishingSaleModel } from "@hype/db";

import { type Oid, setupTestDb } from "../commerce/test-helpers";
import { harvestFarm } from "../farm/farm";
import {
	creditsOf,
	ledger,
	opts,
	player,
	ripe,
	T0,
} from "../farm/test-helpers";
import { releaseCatches, sellCatches } from "./sell";
import { angler, basketItem, emptyPond, rowOf } from "./test-helpers";

setupTestDb("fishing-sell");
beforeEach(async () => {
	await emptyPond();
});

const CAP = FARM_RULES.weeklyCapCents;
const NOW = { now: T0 };
const paidBefore = (userId: Oid, paidCents: number) =>
	FarmWeekModel.create({ paidCents, userId, week: "2026-11-30" });

async function fisher(...items: ReturnType<typeof basketItem>[]) {
	const p = await player();
	await angler(p.userId, { basket: items });
	return p;
}

describe("selling", () => {
	test("pays credits, XP and one ledger line for the lot", async () => {
		const items = [basketItem("boot"), basketItem("gator")];
		const total = items.reduce((sum, { cents }) => sum + cents, 0);
		const p = await fisher(...items);
		const result = await sellCatches(p.id, undefined, NOW);
		expect(result).toMatchObject({ count: 2, creditsCents: total });
		expect(result.play?.xp).toBe(2 * ARCADE_PLAY_RULES.fishing.actions.sell);
		expect(result.state.basket).toEqual([]);
		expect(result.state.week.paidCents).toBe(total);
		expect(await creditsOf(p.userId)).toBe(total);
		const lines = await ledger(p.userId, "fishing.sell");
		expect(lines).toHaveLength(1);
		const row = await FishingSaleModel.findOne({ userId: p.userId }).lean();
		expect(String(lines[0]?.refId)).toBe(String(row?._id));
	});

	test("several requests at the same moment pay once", async () => {
		const item = basketItem("bass");
		const p = await fisher(item);
		const ids = [String(item._id)];
		const results = await Promise.allSettled([
			sellCatches(p.id, ids, NOW),
			sellCatches(p.id, ids, NOW),
			sellCatches(p.id, undefined, NOW),
			releaseCatches(p.id, ids, NOW),
		]);
		expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
		expect([0, item.cents]).toContain(await creditsOf(p.userId));
		expect((await rowOf(p.userId))?.basket).toHaveLength(0);
	});

	test("only what is named goes, and only what is there", async () => {
		const [boot, duck] = [basketItem("boot"), basketItem("duck")];
		const p = await fisher(boot, duck);
		await sellCatches(p.id, [String(duck._id)], NOW);
		await expect(
			sellCatches(p.id, [String(duck._id)], NOW)
		).rejects.toMatchObject({ code: "FISHING_NOTHING_THERE" });
		const back = await releaseCatches(p.id, [String(boot._id)], NOW);
		expect(back).toMatchObject({ count: 1, state: { basket: [] } });
		expect(await creditsOf(p.userId)).toBe(duck.cents);
	});
});

describe("the weekly cap", () => {
	test("what it does not pay in full stays in the basket", async () => {
		const [boot, gator] = [basketItem("boot"), basketItem("gator")];
		const p = await fisher(boot, gator);
		await paidBefore(p.userId, CAP - boot.cents);
		const result = await sellCatches(p.id, undefined, NOW);
		expect(result).toMatchObject({ count: 1, creditsCents: boot.cents });
		expect(result.state.basket.map((i) => i.catchId)).toEqual(["gator"]);
		await expect(sellCatches(p.id, undefined, NOW)).rejects.toMatchObject({
			code: "ARCADE_WEEK_FULL",
		});
		const monday = { now: new Date("2026-12-07T00:00:00Z") };
		const next = await sellCatches(p.id, undefined, monday);
		expect(next.creditsCents).toBe(gator.cents);
	});

	test("farm and pond at the same moment never pay past it", async () => {
		const item = basketItem("gator");
		const p = await fisher(item);
		await paidBefore(p.userId, CAP - item.cents);
		await ripe(p.userId, "squash");
		await Promise.allSettled([
			harvestFarm(p.id, opts(T0)),
			sellCatches(p.id, undefined, NOW),
		]);
		const week = await FarmWeekModel.findOne({ userId: p.userId }).lean();
		expect(week?.paidCents).toBeLessThanOrEqual(CAP);
		expect(await creditsOf(p.userId)).toBe(
			(week?.paidCents ?? 0) - (CAP - item.cents)
		);
	});
});
