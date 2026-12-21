// Daily cap on "Time Played" XP (#199): at most LIMITS.maxTimeXpPerDay base
// XP per player and UTC day from playtime; other XP reasons, gems and lucky
// coins are not limited by it. The pure helpers run without a database; the
// flush cases use the economy harness (TEST_DATABASE_URL, see economy.test.ts).
import { describe, expect, test } from "bun:test";
import { GamePlayerStateModel } from "@hype/db";
import { LIMITS } from "@hype/game-contract";
import { utcDayKey } from "./clock";
import {
	A,
	bonusPct,
	boosted,
	profileOf,
	setupEconomyTests,
	simServer,
} from "./economy.fixtures";
import { timeXpAllowed, timeXpOf } from "./playtime";

const CAP = LIMITS.maxTimeXpPerDay;

describe("time XP cap helpers", () => {
	test("the cap starts at 12,500 base XP a day", () => {
		expect(CAP).toBe(12_500);
	});

	test("grants up to what is left of the cap, never negative", () => {
		expect(timeXpAllowed(85, 0)).toBe(85);
		expect(timeXpAllowed(85, CAP - 40)).toBe(40);
		expect(timeXpAllowed(85, CAP)).toBe(0);
		expect(timeXpAllowed(85, CAP + 500)).toBe(0);
		expect(timeXpAllowed(170, 0, 100)).toBe(100);
	});

	test("today's state resets on a new UTC day and says when", () => {
		const now = new Date("2026-12-21T22:30:00Z");
		const reset = Date.parse("2026-12-22T00:00:00Z") / 1000;
		expect(
			timeXpOf({ econDay: "2026-12-21", timeXpToday: 12_000 }, now)
		).toEqual({ cap: CAP, earned: 12_000, remaining: 500, resetsAt: reset });
		expect(
			timeXpOf({ econDay: "2026-12-21", timeXpToday: CAP + 10 }, now).remaining
		).toBe(0);
		expect(timeXpOf({ econDay: "2026-12-20", timeXpToday: CAP }, now)).toEqual({
			cap: CAP,
			earned: 0,
			remaining: CAP,
			resetsAt: reset,
		});
		expect(timeXpOf(undefined, now).earned).toBe(0);
	});
});

setupEconomyTests();

async function accrualOf(steamId: string) {
	return (
		await GamePlayerStateModel.findOne({ steamId }).lean<{
			accrual: Record<string, number | string>;
		}>()
	)?.accrual;
}

/** Player A on a fresh server with `timeXpToday` preset on `day`. */
async function seeded(day: string, timeXpToday: number) {
	const sim = await simServer();
	const now = sim.now();
	sim.connect(A, "Player", now - 560);
	await sim.flush();
	await GamePlayerStateModel.updateOne(
		{ steamId: A },
		{ $set: { "accrual.econDay": day, "accrual.timeXpToday": timeXpToday } },
		{ upsert: true }
	);
	return { now, sim };
}

describe("time XP cap on playtime flushes", () => {
	test("only what is left of today's cap is granted", async () => {
		const { now, sim } = await seeded(utcDayKey(new Date()), CAP - 40);
		sim.counter(A, "playtime:red", 540);
		sim.flushCounters(A, { from: now - 540, to: now });
		await sim.flush();
		const pct = await bonusPct(sim, A, new Date(now * 1000));
		expect((await profileOf(A))?.score).toBe(boosted(40, pct));
		expect(await accrualOf(A)).toMatchObject({
			econSeconds: 540,
			timeXpToday: CAP,
			xpSec: 240,
		});
	});

	test("at the cap, time XP stops but kill XP, gems and coins still come", async () => {
		const { now, sim } = await seeded(utcDayKey(new Date()), CAP);
		sim.counter(A, "playtime:red", 540);
		sim.counter(A, "xp:kill", 30_000);
		sim.flushCounters(A, { from: now - 540, to: now });
		await sim.flush();
		const pct = await bonusPct(sim, A, new Date(now * 1000));
		const p = await profileOf(A);
		expect(p?.score).toBe(boosted(30, pct));
		expect(p?.gems).toBeGreaterThan(0);
		expect(p?.luckycoins).toBeGreaterThan(0);
		expect((await accrualOf(A))?.timeXpToday).toBe(CAP);
	});

	test("yesterday's total does not count today", async () => {
		const { now, sim } = await seeded("2000-01-01", CAP);
		sim.counter(A, "playtime:red", 540);
		sim.flushCounters(A, { from: now - 540, to: now });
		await sim.flush();
		const pct = await bonusPct(sim, A, new Date(now * 1000));
		expect((await profileOf(A))?.score).toBe(boosted(85, pct));
		expect(await accrualOf(A)).toMatchObject({
			econDay: utcDayKey(new Date()),
			timeXpToday: 85,
		});
	});
});
