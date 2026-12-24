// casino.towers: the ladder, bombs, and lucky coins.
import {
	beforeAll,
	beforeEach,
	describe,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";
import {
	GameServerBudgetModel,
	GameTowerRunModel,
	ProfileModel,
} from "@hype/db";
import {
	TOWERS_LUCKY_COINS,
	type TowersCashoutResult,
	type TowersStartResult,
	type TowersStepResult,
	towersMultiplier,
	towersPayout,
	towersRows,
} from "@hype/game-contract";

import type { App } from "../../../app";
import { clearGameDb, setupGameTests } from "../testing/setup";
import { createSimServer } from "../testing/sim";
import { credits, join, luckycoins, ok, run } from "./casino-test-helpers";
import { rowBombs } from "./towers";

const A = "76561198000004321";

let app: App;

// Cold runs build indexes and replica-set transactions; keep each test well clear of 5 s.
setDefaultTimeout(30_000);

beforeAll(async () => {
	app = await setupGameTests([
		"GameBounty",
		"GameDuel",
		"GameJackpotRound",
		"GameTargetRound",
		"GameTowerRun",
	]);
}, 120_000);

beforeEach(async () => {
	await clearGameDb();
});

/* ----------------------------------- towers --------------------------------- */

async function bombsOf(runId: string, row: number): Promise<number[]> {
	const r = await GameTowerRunModel.findById(runId)
		.select("+serverSeed")
		.lean();
	if (!r) {
		throw new Error("run not found");
	}
	return rowBombs(
		r.difficulty as "easy" | "medium" | "hard",
		r.serverSeed,
		r.clientSeed,
		row
	);
}

async function safeColumn(runId: string, row: number, columns: number) {
	const bombs = await bombsOf(runId, row);
	return [1, 2, 3].slice(0, columns).find((c) => !bombs.includes(c)) ?? 1;
}

describe("casino.towers", () => {
	test("start debits stake + 15 lucky coins; steps and cash-out pay the ladder", async () => {
		const sim = await createSimServer(app);
		await join(sim, [A]);
		const start = ok<TowersStartResult>(
			await run(sim, "casino.towers.start", A, {
				difficulty: "easy",
				stakeCents: 500,
			})
		);
		expect(start.totalRows).toBe(towersRows("easy", 500));
		expect(start.totalRows).toBe(10);
		expect(start.luckyCoins).toBe(100 - TOWERS_LUCKY_COINS);
		expect(await credits(A)).toBe(99_500);
		expect(await luckycoins(A)).toBe(85);

		for (let row = 0; row < 2; row += 1) {
			// biome-ignore lint/performance/noAwaitInLoops: steps are sequential
			const column = await safeColumn(start.runId, row, 3);
			const step = ok<TowersStepResult>(
				await run(sim, "casino.towers.step", A, { column, runId: start.runId })
			);
			expect(step).toMatchObject({
				cleared: row + 1,
				safe: true,
				status: "active",
			});
			expect(step.layout).toBeNull();
		}
		const out = ok<TowersCashoutResult>(
			await run(
				sim,
				"casino.towers.cashout",
				A,
				{ runId: start.runId },
				{ duplicate: true }
			)
		);
		expect(out.multiplier).toBe(towersMultiplier("easy", 2));
		expect(out.payoutCents).toBe(towersPayout(500, 14));
		expect(out.payoutCents).toBe(700);
		expect(out.layout).toHaveLength(10);
		expect(await credits(A)).toBe(99_500 + 700);
		const budget = await GameServerBudgetModel.findOne({
			serverId: sim.serverId,
		}).lean();
		expect(budget?.creditsOutCents).toBe(200);
		expect(
			await run(sim, "casino.towers.step", A, { column: 1, runId: start.runId })
		).toMatchObject({ code: "RUN_NOT_ACTIVE", status: "rejected" });
	});

	test("a bomb loses the stake; hard has one safe staircase; top cashes out", async () => {
		const sim = await createSimServer(app);
		await join(sim, [A]);
		const s1 = ok<TowersStartResult>(
			await run(sim, "casino.towers.start", A, {
				difficulty: "hard",
				stakeCents: 10_000,
			})
		);
		expect(s1.totalRows).toBe(3);
		const bombs = await bombsOf(s1.runId, 0);
		expect(bombs).toHaveLength(2);
		const lost = ok<TowersStepResult>(
			await run(sim, "casino.towers.step", A, {
				column: bombs[0],
				runId: s1.runId,
			})
		);
		expect(lost).toMatchObject({ payoutCents: 0, safe: false, status: "lost" });
		expect(lost.layout?.[0]?.bombs).toEqual(bombs);
		expect(await credits(A)).toBe(90_000);

		const s2 = ok<TowersStartResult>(
			await run(sim, "casino.towers.start", A, {
				difficulty: "medium",
				stakeCents: 10_000,
			})
		);
		expect(s2.totalRows).toBe(3);
		expect(
			await run(sim, "casino.towers.step", A, { column: 3, runId: s2.runId })
		).toMatchObject({ code: "INVALID_COLUMN", status: "rejected" });
		let last: TowersStepResult | null = null;
		for (let row = 0; row < 3; row += 1) {
			// biome-ignore lint/performance/noAwaitInLoops: steps are sequential
			const column = await safeColumn(s2.runId, row, 2);
			last = ok<TowersStepResult>(
				await run(sim, "casino.towers.step", A, { column, runId: s2.runId })
			);
		}
		expect(last?.status).toBe("cashedOut");
		expect(last?.payoutCents).toBe(towersPayout(10_000, 19));
		expect(await credits(A)).toBe(80_000 + 19_000);
	});

	test("lucky coins are required; starting again refunds the previous stake", async () => {
		const sim = await createSimServer(app);
		await join(sim, [A], { luckycoins: 20 });
		const s1 = ok<TowersStartResult>(
			await run(sim, "casino.towers.start", A, {
				difficulty: "easy",
				stakeCents: 1000,
			})
		);
		expect(
			await run(sim, "casino.towers.start", A, {
				difficulty: "easy",
				stakeCents: 1000,
			})
		).toMatchObject({ code: "NOT_ENOUGH_LUCKY_COINS", status: "rejected" });
		await ProfileModel.updateOne({ steamId: A }, { $set: { luckycoins: 15 } });
		const s2 = ok<TowersStartResult>(
			await run(sim, "casino.towers.start", A, {
				difficulty: "easy",
				stakeCents: 200,
			})
		);
		expect(s2.replacedRefundCents).toBe(1000);
		expect(await credits(A)).toBe(100_000 - 200);
		const old = await GameTowerRunModel.findById(s1.runId).lean();
		expect(old?.status).toBe("refunded");
	});
});
