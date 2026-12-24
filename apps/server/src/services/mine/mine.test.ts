// Australium Mine against a real replica set: the server's clock decides what
// hits and helpers dig, over any number of tabs, and helpers and veins cost
// what the player saw. Smelting is in smelt.test.ts.
import { beforeEach, describe, expect, test } from "bun:test";
import {
	emptyLevels,
	MINE_GRAINS,
	MINE_GRAINS_MAX,
	MINE_HELPER_IDS,
	MINE_IDLE_MS,
	MINE_RULES,
	type MineLevels,
	mineHitGrains,
	minePrice,
	mineSecondGrains,
} from "@hype/contracts/mine-rules";
import { MineModel } from "@hype/db";

import { type Oid, setupTestDb } from "../commerce/test-helpers";
import { at, player, T0 } from "../farm/test-helpers";
import { blastMine, buyHelper, digMine, getMine } from "./mine";

setupTestDb("mine");
beforeEach(async () => {
	await MineModel.deleteMany({});
});

const FULL = Object.fromEntries(
	MINE_HELPER_IDS.map((id) => [id, MINE_RULES.levels])
) as MineLevels;

/** A mine in a given state, last touched at T0. */
const mine = (
	userId: Oid,
	fields: { grains?: number; levels?: Partial<MineLevels>; vein?: number }
) =>
	MineModel.create({
		dugAt: T0,
		grains: 0,
		hitsAt: T0,
		userId,
		v: 1,
		...fields,
		levels: { ...emptyLevels(), ...fields.levels },
	});

const stored = (userId: Oid) => MineModel.findOne({ userId }).lean();

describe("digging", () => {
	test("a look writes nothing; the first hit starts the mine", async () => {
		const p = await player();
		const fresh = await getMine(p.id, { now: T0 });
		expect(fresh).toMatchObject({ bars: 0, grains: 0, vein: 0 });
		expect(await stored(p.userId)).toBeNull();
		const { counted, state } = await digMine(p.id, 1, { now: T0 });
		expect(counted).toBe(1);
		expect(state.grains).toBe(MINE_GRAINS);
		expect(await MineModel.countDocuments({ userId: p.userId })).toBe(1);
	});

	test("at most ten hits a second count, and five seconds wait", async () => {
		const p = await player();
		await mine(p.userId, {});
		const second = await digMine(p.id, 100, { now: at(1000) });
		expect(second.counted).toBe(10);
		const again = await digMine(p.id, 100, { now: at(1000) });
		expect(again.counted).toBe(0);
		const late = await digMine(p.id, 100, { now: at(60_000) });
		expect(late.counted).toBe(50);
		expect(late.state.grains).toBe(60 * MINE_GRAINS);
	});

	test("many tabs at once share the ten hits a second", async () => {
		const p = await player();
		await mine(p.userId, {});
		const results = await Promise.all(
			[1, 2, 3, 4].map(() => digMine(p.id, 20, { now: at(2000) }))
		);
		expect(results.reduce((sum, r) => sum + r.counted, 0)).toBe(20);
		expect((await stored(p.userId))?.grains).toBe(20 * MINE_GRAINS);
	});

	test("two first hits at once make one mine", async () => {
		const p = await player();
		await Promise.allSettled([
			digMine(p.id, 50, { now: T0 }),
			digMine(p.id, 50, { now: T0 }),
		]);
		expect(await MineModel.countDocuments({ userId: p.userId })).toBe(1);
		expect((await stored(p.userId))?.grains).toBe(50 * MINE_GRAINS);
	});
});

describe("helpers", () => {
	test("dig by the server's clock and count no second twice", async () => {
		const p = await player();
		await mine(p.userId, { levels: { miniSentry: 3 } });
		const perSecond = mineSecondGrains({ ...emptyLevels(), miniSentry: 3 }, 0);
		// 1.7 s is one second now and the rest later.
		const first = await digMine(p.id, 1, { now: at(1700) });
		expect(first.state.grains).toBe(perSecond + MINE_GRAINS);
		const seen = await getMine(p.id, { now: at(2000) });
		expect(seen.grains).toBe(2 * perSecond + MINE_GRAINS);
		const twice = await getMine(p.id, { now: at(2000) });
		expect(twice.grains).toBe(seen.grains);
		const next = await digMine(p.id, 1, { now: at(2000) });
		expect(next.state.grains).toBe(2 * perSecond + 2 * MINE_GRAINS);
	});

	test("stop after eight hours and go on after the next hit", async () => {
		const p = await player();
		await mine(p.userId, { levels: { dispenser: 2 } });
		const perSecond = mineSecondGrains({ ...emptyLevels(), dispenser: 2 }, 0);
		const most = (perSecond * MINE_IDLE_MS) / 1000;
		const end = await getMine(p.id, { now: at(MINE_IDLE_MS) });
		expect(end.grains).toBe(most);
		const week = at(7 * 24 * 3_600_000);
		const late = await getMine(p.id, { now: week });
		expect(late.grains).toBe(most);
		expect(late.away.stopped).toBe(true);
		expect(late.secondsLeft).toBe(0);
		const { state } = await digMine(p.id, 1, { now: week });
		expect(state.grains).toBe(most + MINE_GRAINS);
		expect(state.secondsLeft).toBe(MINE_IDLE_MS / 1000);
		const after = await getMine(p.id, {
			now: new Date(week.getTime() + 10_000),
		});
		expect(after.grains).toBe(most + MINE_GRAINS + 10 * perSecond);
	});

	test("cost what the player saw, once", async () => {
		const p = await player();
		const price = minePrice("miniSentry", 0, 2);
		await mine(p.userId, { grains: 10 * price });
		const order = { count: 2, from: 0, helper: "miniSentry" as const };
		const results = await Promise.allSettled([
			buyHelper(p.id, order, { now: T0 }),
			buyHelper(p.id, order, { now: T0 }),
		]);
		expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
		const refused = results.find((r) => r.status === "rejected");
		expect((refused as PromiseRejectedResult).reason.code).toBe("MINE_CHANGED");
		const row = await stored(p.userId);
		expect(row?.levels?.miniSentry).toBe(2);
		expect(row?.grains).toBe(9 * price);
	});

	test("need the ore, and end at the top level", async () => {
		const p = await player();
		await mine(p.userId, {
			grains: minePrice("pickaxe", 48, 2),
			levels: { pickaxe: 48 },
		});
		await expect(
			buyHelper(p.id, { count: 50, from: 0, helper: "payload" }, { now: T0 })
		).rejects.toMatchObject({ code: "NOT_ENOUGH_ORE" });
		const { count, state } = await buyHelper(
			p.id,
			{ count: 10, from: 48, helper: "pickaxe" },
			{ now: T0 }
		);
		expect(count).toBe(2);
		expect(state.grains).toBe(0);
		await expect(
			buyHelper(p.id, { count: 1, from: 49, helper: "pickaxe" }, { now: T0 })
		).rejects.toMatchObject({ code: "MINE_HELPER_FULL" });
	});
});

describe("a new vein", () => {
	test("needs a full mine, takes ore and helpers, digs 10 % faster", async () => {
		const p = await player();
		await mine(p.userId, { grains: 500, levels: { ...FULL, payload: 49 } });
		await expect(blastMine(p.id, 0, { now: T0 })).rejects.toMatchObject({
			code: "MINE_NOT_FULL",
		});
		await MineModel.updateOne(
			{ userId: p.userId },
			{ $set: { bars: 7, barDay: "2026-12-02", levels: FULL } }
		);
		const blasts = await Promise.allSettled([
			blastMine(p.id, 0, { now: T0 }),
			blastMine(p.id, 0, { now: T0 }),
		]);
		expect(blasts.filter((r) => r.status === "fulfilled")).toHaveLength(1);
		const state = await getMine(p.id, { now: T0 });
		expect(state).toMatchObject({
			bars: 7,
			dug: 0,
			grains: 0,
			levels: emptyLevels(),
			vein: 1,
		});
		const hit = await digMine(p.id, 1, { now: at(1000) });
		expect(hit.state.grains).toBe(11);
	});

	test("the tenth new vein is the last", async () => {
		const p = await player();
		await mine(p.userId, { levels: FULL, vein: MINE_RULES.veins });
		await expect(
			blastMine(p.id, MINE_RULES.veins, { now: T0 })
		).rejects.toMatchObject({ code: "MINE_LAST_VEIN" });
	});
});

describe("the far end of the game", () => {
	test("a full mine in the last vein stays exact to the grain", async () => {
		const p = await player();
		const start = 999_999_999_999_937;
		const levels = FULL;
		await mine(p.userId, { grains: 937, levels, vein: MINE_RULES.veins });
		const perSecond = mineSecondGrains(levels, MINE_RULES.veins);
		const perHit = mineHitGrains(levels, MINE_RULES.veins);
		const day = at(MINE_IDLE_MS);
		const { counted, state } = await digMine(p.id, 50, { now: day });
		const exact =
			937n +
			BigInt(perSecond) * BigInt(MINE_IDLE_MS / 1000) +
			BigInt(counted) * BigInt(perHit);
		expect(BigInt(state.grains)).toBe(exact);
		expect(BigInt((await stored(p.userId))?.grains ?? 0)).toBe(exact);
		// At its end the mine is full, and still takes nothing away.
		await MineModel.updateOne(
			{ userId: p.userId },
			{ $set: { dug: start, dugAt: T0, grains: start } }
		);
		const end = await digMine(p.id, 1, { now: at(MINE_IDLE_MS + 5000) });
		expect(end.state.grains).toBe(MINE_GRAINS_MAX);
		expect(end.state.dug).toBe(MINE_GRAINS_MAX);
		expect(Number.isSafeInteger(end.state.grains + 1)).toBe(true);
	});
});
