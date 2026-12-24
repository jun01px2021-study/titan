// casino.bounty: placing, claiming, rules and limits.
import {
	beforeAll,
	beforeEach,
	describe,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";
import {
	GameBountyModel,
	GameServerBudgetModel,
	GameServerModel,
} from "@hype/db";
import type { BountiesTopPage, BountyClaimResult } from "@hype/game-contract";

import type { App } from "../../../app";
import { clearGameDb, setupGameTests } from "../testing/setup";
import { createSimServer } from "../testing/sim";
import { credits, IMM, join, ok, run } from "./casino-test-helpers";

const A = "76561198000004321";
const B = "76561198000000001";
const C = "76561198000000002";
const D = "76561198000000003";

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

/* ---------------------------------- bounties -------------------------------- */

describe("casino.bounty", () => {
	test("place escrows, the killer claims every open bounty once", async () => {
		const sim = await createSimServer(app);
		await join(sim, [A, B, C]);
		const p1 = ok<{ targetOpenCents: number }>(
			await run(sim, "casino.bounty.place", A, {
				amountCents: 1500,
				targetSteamId: C,
			})
		);
		expect(p1.targetOpenCents).toBe(1500);
		const p2 = ok<{ targetOpenCents: number }>(
			await run(sim, "casino.bounty.place", B, {
				amountCents: 500,
				targetSteamId: C,
			})
		);
		expect(p2.targetOpenCents).toBe(2000);
		expect(await credits(A)).toBe(98_500);

		const snap = await sim.snapshot(C, { sections: ["bounty"] });
		const sections = (snap.body?.sections ?? {}) as Record<string, unknown>;
		expect(sections.bounty).toEqual({
			count: 2,
			openCents: 2000,
		});

		const top = (await (
			await sim.request("GET", "/bounties/top")
		).json()) as BountiesTopPage;
		expect(top.items[0]).toMatchObject({
			name: "Name 02",
			rank: 1,
			steamId: C,
			totalCents: 2000,
		});

		const row = sim.emit("casino.bounty.claim", B, { victimSteamId: C }, IMM);
		await sim.flush({ concurrent: 3 });
		const claim = (await sim.flush()).results.get(sim.eventId(row.seq));
		// The concurrent flush already acked it; re-emit nothing, check state.
		expect(claim).toBeUndefined();
		expect(await credits(B)).toBe(99_500 + 2000);
		const open = await GameBountyModel.countDocuments({ status: "open" });
		expect(open).toBe(0);
		expect(
			await run(sim, "casino.bounty.claim", A, { victimSteamId: C })
		).toMatchObject({ code: "NO_BOUNTY", status: "rejected" });
		const budget = await GameServerBudgetModel.findOne({
			serverId: sim.serverId,
		}).lean();
		expect(budget?.p2pTransfersCents).toBe(4000);
	});

	test("rules: self, absent target, claim result", async () => {
		const sim = await createSimServer(app);
		await join(sim, [A, B]);
		expect(
			await run(sim, "casino.bounty.place", A, {
				amountCents: 100,
				targetSteamId: A,
			})
		).toMatchObject({ code: "CANNOT_TARGET_SELF", status: "rejected" });
		expect(
			await run(sim, "casino.bounty.place", A, {
				amountCents: 100,
				targetSteamId: D,
			})
		).toMatchObject({ code: "NOT_PRESENT", status: "rejected" });
		expect(
			await run(sim, "casino.bounty.place", A, {
				amountCents: 9,
				targetSteamId: B,
			})
		).toMatchObject({ code: "INVALID_PAYLOAD", status: "rejected" });
		ok(
			await run(sim, "casino.bounty.place", A, {
				amountCents: 250,
				targetSteamId: B,
			})
		);
		const claim = ok<BountyClaimResult>(
			await run(sim, "casino.bounty.claim", A, { victimSteamId: B })
		);
		expect(claim).toMatchObject({ bounties: 1, claimedCents: 250 });
		expect(await credits(A)).toBe(100_000);
	});

	test("the bounty drain is stopped by the p2p budget; the token stays live (#825)", async () => {
		const sim = await createSimServer(app);
		await join(sim, [A, B, C]);
		await GameServerModel.updateOne(
			{ _id: sim.serverId },
			{ $set: { "budgets.p2pTransfersCents": 3000 } }
		);
		ok(
			await run(sim, "casino.bounty.place", A, {
				amountCents: 2000,
				targetSteamId: B,
			})
		);
		expect(
			await run(sim, "casino.bounty.claim", C, { victimSteamId: B })
		).toMatchObject({ code: "BUDGET_EXCEEDED", status: "rejected" });
		const server = await GameServerModel.findById(sim.serverId).lean();
		expect(server?.suspendedAt ?? null).toBeNull();
		expect(await credits(C)).toBe(100_000);
	});

	test("community servers cannot emit casino events", async () => {
		const sim = await createSimServer(app, { trust: "community" });
		await join(sim, [A, B]);
		expect(
			await run(sim, "casino.bounty.place", A, {
				amountCents: 100,
				targetSteamId: B,
			})
		).toMatchObject({ code: "FORBIDDEN_TYPE", status: "rejected" });
		const res = await sim.request("GET", "/bounties/top");
		expect(res.status).toBe(403);
	});
});
