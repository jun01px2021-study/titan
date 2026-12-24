// Held value-flow events (#1134): a background event over its server's budget
// is held (`BUDGET_HELD`) and applied by the replay job once the budget has
// room, at most once; an immediate event is refused on the spot; a hold that
// never finds room is given up after `BUDGET_HOLD_HOURS`.
import { beforeAll, beforeEach, describe, expect, test } from "bun:test";

import { GameEventModel, GameServerModel } from "@hype/db";

import type { App } from "../../../app";
import { registerTestEvents } from "../testing/fixtures";
import { clearGameDb, setupGameTests } from "../testing/setup";
import { createSimServer, type SimServer } from "../testing/sim";
import { replayHeldEvents } from "./budget-hold";
import { BUDGET_HOLD_HOURS } from "./budget-text";
import { A, credits } from "./protocol.fixtures";

let app: App;

beforeAll(async () => {
	app = await setupGameTests();
	registerTestEvents();
}, 120_000);

beforeEach(async () => {
	await clearGameDb();
});

const HOUR = 3_600_000;

/** A server whose hourly credits-out cap is `limit` cents, with A connected. */
async function capped(limit: number): Promise<SimServer> {
	const sim = await createSimServer(app);
	await GameServerModel.updateOne(
		{ _id: sim.serverId },
		{ $set: { "budgets.creditsOutCents": limit } }
	);
	sim.connect(A);
	await sim.flush();
	return sim;
}

const rowOf = (sim: SimServer, seq: number) =>
	GameEventModel.findOne({ installId: sim.installId, seq }).lean<{
		code?: string | null;
		extra?: Record<string, unknown> | null;
		status: string;
	}>();

describe("held budget events (#1134)", () => {
	test("a held grant waits while the hour is full, then is applied once by the replay", async () => {
		const sim = await capped(1000);
		sim.emit("debug.testGrant", A, { cents: 600 });
		const over = sim.emit("debug.testGrant", A, { cents: 600 });
		const { results } = await sim.flush();
		expect(results.get(sim.eventId(over.seq))).toMatchObject({
			code: "BUDGET_HELD",
			status: "rejected",
		});
		expect(await credits(A)).toBe(600);

		// Same hour: still no room, nothing moves.
		expect(await replayHeldEvents(new Date())).toEqual({ full: 1 });
		expect(await credits(A)).toBe(600);

		// Next hour: applied, and the row says it was held.
		const later = new Date(Date.now() + HOUR);
		expect(await replayHeldEvents(later)).toEqual({ applied: 1 });
		expect(await credits(A)).toBe(1200);
		const row = await rowOf(sim, over.seq);
		expect(row?.status).toBe("applied");
		expect(row?.code ?? null).toBeNull();
		expect(row?.extra?.heldFor).toMatchObject({ field: "creditsOutCents" });

		// Never twice.
		expect(await replayHeldEvents(later)).toEqual({});
		expect(await credits(A)).toBe(1200);
	});

	test("an event larger than the whole cap stays held until staff raise the cap", async () => {
		const sim = await capped(1000);
		const big = sim.emit("debug.testGrant", A, { cents: 1500 });
		const { results } = await sim.flush();
		expect(results.get(sim.eventId(big.seq))?.code).toBe("BUDGET_HELD");
		const later = new Date(Date.now() + HOUR);
		expect(await replayHeldEvents(later)).toEqual({ oversize: 1 });
		expect(await credits(A)).toBe(0);
		await GameServerModel.updateOne(
			{ _id: sim.serverId },
			{ $set: { "budgets.creditsOutCents": 5000 } }
		);
		expect(await replayHeldEvents(later)).toEqual({ applied: 1 });
		expect(await credits(A)).toBe(1500);
	});

	test("an event a player waits on is refused, not held", async () => {
		const sim = await capped(1000);
		sim.emit("debug.testImmediate", A, { cents: 600 });
		const over = sim.emit("debug.testImmediate", A, { cents: 600 });
		const { results } = await sim.flush();
		expect(results.get(sim.eventId(over.seq))).toMatchObject({
			code: "BUDGET_EXCEEDED",
			status: "rejected",
		});
		expect(await replayHeldEvents(new Date(Date.now() + HOUR))).toEqual({});
		expect(await credits(A)).toBe(600);
	});

	test(`a hold with no room for ${BUDGET_HOLD_HOURS} hours is given up and nothing moves`, async () => {
		const sim = await capped(1000);
		sim.emit("debug.testGrant", A, { cents: 600 });
		const over = sim.emit("debug.testGrant", A, { cents: 600 });
		await sim.flush();
		const late = new Date(Date.now() + (BUDGET_HOLD_HOURS + 1) * HOUR);
		expect(await replayHeldEvents(late)).toEqual({ gaveUp: 1 });
		const row = await rowOf(sim, over.seq);
		expect(row).toMatchObject({ code: "BUDGET_EXCEEDED", status: "rejected" });
		expect(await credits(A)).toBe(600);
		// Only counters wait for a result in the game: nothing to tell it here.
		expect(((await sim.revs([A])) as { notices?: unknown }).notices).toBe(
			undefined
		);
	});
});
