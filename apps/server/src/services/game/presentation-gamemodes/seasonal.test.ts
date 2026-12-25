// Seasonal: boss XP, its caps, and the holiday calendar.
import {
	beforeAll,
	beforeEach,
	describe,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";
import { GameSeasonalDailyModel, ProfileModel } from "@hype/db";
import {
	activeHolidays,
	catalogue,
	SEASONAL_BOSS_REWARDS_PER_DAY,
	SEASONAL_BOSS_XP,
} from "@hype/game-contract";

import type { App } from "../../../app";
import { clearGameDb, setupGameTests } from "../testing/setup";
import { createSimServer } from "../testing/sim";
import { resetDodgeballCaches } from "./dodgeball";
import {
	A,
	B,
	D,
	join,
	ok,
	rejected,
	run,
} from "./presentation-gamemodes.fixtures";

let app: App;

// Cold runs build indexes and replica-set transactions; keep each test well clear of 5 s.
setDefaultTimeout(30_000);

beforeAll(async () => {
	app = await setupGameTests([
		"NovusMap",
		"NovusMission",
		"NovusMissionCompletion",
		"NovusSession",
		"NovusWave",
	]);
}, 120_000);

beforeEach(async () => {
	await clearGameDb();
	resetDodgeballCaches();
});

/* --------------------------------- seasonal -------------------------------- */

describe("seasonal", () => {
	test("XP reasons are declared with caps", () => {
		for (const reason of ["pageCollected", "escaped", "tribute"]) {
			const def = catalogue.xpReasons.get(reason);
			expect(def?.domain).toBe("presentation-gamemodes");
			expect(def?.capPerMinute).toBeGreaterThan(0);
		}
		// One award always fits the per-minute burst (no clamping of a single escape/page).
		expect(catalogue.xpReasons.get("escaped")?.capPerMinute).toBe(50_000);
		expect(catalogue.xpReasons.get("pageCollected")?.capPerMinute).toBe(40_000);
		expect(catalogue.xpReasons.get("tribute")?.capPerMinute).toBe(2000);
	});

	test("boss defeated: every participant gets the boss XP once (duplicate + concurrent)", async () => {
		const sim = await createSimServer(app);
		await join(sim, [A, B]);
		sim.emit("seasonal.boss.defeated", null, {
			boss: "monoculus",
			participants: [A, B, B],
		});
		await sim.flush({ concurrent: 3 });
		await sim.flush({ duplicate: true });
		const docs = await ProfileModel.find(
			{ steamId: { $in: [A, B] } },
			{ score: 1, steamId: 1 }
		).lean();
		for (const d of docs) {
			expect(d.score).toBe(SEASONAL_BOSS_XP);
		}
		expect(
			await GameSeasonalDailyModel.countDocuments({ bossRewards: 1 })
		).toBe(2);
	});

	test("boss rewards are capped per player and day; absent participants reject", async () => {
		const sim = await createSimServer(app);
		await join(sim, [A, B]);
		const profile = await ProfileModel.findOne({ steamId: A }).lean();
		await GameSeasonalDailyModel.create({
			bossRewards: SEASONAL_BOSS_REWARDS_PER_DAY,
			day: new Date().toISOString().slice(0, 10),
			steamId: A,
			userId: profile?.userId,
		});
		const r = ok<{ capped: string[]; rewarded: string[] }>(
			await run(sim, "seasonal.boss.defeated", null, {
				boss: "merasmus",
				participants: [A, B],
			})
		);
		expect(r).toMatchObject({ capped: [A], rewarded: [B] });
		rejected(
			await run(sim, "seasonal.boss.defeated", null, {
				boss: "hhh",
				participants: [A, D],
			}),
			"NOT_PRESENT"
		);
	});

	test("community servers cannot emit the value-class boss event", async () => {
		const sim = await createSimServer(app, { trust: "community" });
		await join(sim, [A]);
		rejected(
			await run(sim, "seasonal.boss.defeated", null, {
				boss: "hhh",
				participants: [A],
			}),
			"FORBIDDEN_TYPE"
		);
		// Settings / progress classes stay allowed on community servers.
		ok(
			await run(sim, "cosmetics.set", A, {
				b: 1,
				g: 1,
				kind: "bodyColor",
				r: 1,
			})
		);
	});

	test("holiday calendar and the seasonal server section", async () => {
		expect(activeHolidays(new Date("2026-10-02T00:00:00Z"))).toMatchObject({
			christmas: false,
			halloween: true,
			halloweenPhase1: true,
		});
		expect(activeHolidays(new Date("2026-12-12T00:00:00Z"))).toMatchObject({
			christmas: true,
			christmasPhase1: false,
			christmasPhase2: true,
		});
		expect(activeHolidays(new Date("2027-01-03T00:00:00Z"))).toMatchObject({
			christmas: true,
			christmasPhase2: true,
			lunar: false,
		});
		expect(activeHolidays(new Date("2026-04-08T00:00:00Z"))).toMatchObject({
			aprilFools: true,
			rickMay: true,
		});
		const sim = await createSimServer(app);
		const boot = (await (await sim.request("GET", "/bootstrap")).json()) as {
			sections: {
				seasonal: {
					active: Record<string, boolean>;
					boss: string;
					bossXp: number;
				};
			};
		};
		expect(boot.sections.seasonal.boss).toBe("any");
		expect(boot.sections.seasonal.bossXp).toBe(SEASONAL_BOSS_XP);
		expect(Object.keys(boot.sections.seasonal.active)).toHaveLength(11);
	});
});
