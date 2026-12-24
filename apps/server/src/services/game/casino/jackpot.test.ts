// casino.jackpot: deposits, the weighted draw, limits and repeat delivery.
import {
	beforeAll,
	beforeEach,
	describe,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";
import {
	GameJackpotRoundModel,
	GameServerBudgetModel,
	LedgerEntryModel,
} from "@hype/db";
import { hashSeed, pickWeighted, roll } from "@hype/db/lib/fair";
import type {
	JackpotCurrent,
	JackpotDepositResult,
	JackpotDrawResult,
} from "@hype/game-contract";

import type { App } from "../../../app";
import { clearGameDb, setupGameTests } from "../testing/setup";
import { createSimServer } from "../testing/sim";
import { credits, IMM, join, ok, run } from "./casino-test-helpers";

const A = "76561198000004321";
const B = "76561198000000001";
const C = "76561198000000002";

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

/* ---------------------------------- jackpot --------------------------------- */

describe("casino.jackpot", () => {
	test("deposit escrows, draw pays the weighted winner once (provably fair)", async () => {
		const sim = await createSimServer(app);
		await join(sim, [A, B]);
		const dA = ok<JackpotDepositResult>(
			await run(sim, "casino.jackpot.deposit", A, {
				amountCents: 3000,
				roundId: "round-0001",
			})
		);
		expect(dA).toMatchObject({ entrants: 1, started: true, totalCents: 3000 });
		expect(dA.chanceBp).toBe(10_000);
		const dB = ok<JackpotDepositResult>(
			await run(sim, "casino.jackpot.deposit", B, {
				amountCents: 1000,
				roundId: "round-0001",
			})
		);
		expect(dB).toMatchObject({ chanceBp: 2500, entrants: 2, totalCents: 4000 });
		expect(await credits(A)).toBe(97_000);
		expect(await credits(B)).toBe(99_000);

		// Same deposit again (another event) → ALREADY_ENTERED.
		const again = await run(sim, "casino.jackpot.deposit", A, {
			amountCents: 10,
			roundId: "round-0001",
		});
		expect(again).toMatchObject({
			code: "ALREADY_ENTERED",
			status: "rejected",
		});

		const row = sim.emit(
			"casino.jackpot.draw",
			null,
			{ roundId: "round-0001" },
			IMM
		);
		const flushed = await sim.flush({ duplicate: true });
		const replies = flushed.responses.map((r) =>
			r.body?.results.find((x) => x.id === sim.eventId(row.seq))
		);
		expect(replies.map((r) => r?.status)).toEqual(["applied", "duplicate"]);
		const draw = replies[0]?.result as JackpotDrawResult;
		expect(replies[1]?.result).toEqual(draw);
		expect(draw.totalCents).toBe(4000);
		// The proof reproduces the winner.
		expect(hashSeed(draw.proof.serverSeed)).toBe(draw.proof.serverSeedHash);
		const entries = [
			{ cents: 3000, steamId: A },
			{ cents: 1000, steamId: B },
		];
		const expected = pickWeighted(
			entries,
			(e) => e.cents,
			roll(draw.proof.serverSeed, draw.proof.clientSeed, draw.proof.nonce)
		);
		expect(draw.winnerSteamId).toBe(expected.steamId);
		const winner = draw.winnerSteamId;
		const loser = winner === A ? B : A;
		expect(await credits(winner)).toBe((winner === A ? 97_000 : 99_000) + 4000);
		expect(await credits(loser)).toBe(loser === A ? 97_000 : 99_000);
		// p2p budget counts the loser's deposit only.
		const budget = await GameServerBudgetModel.findOne({
			serverId: sim.serverId,
		}).lean();
		expect(budget?.p2pTransfersCents).toBe(winner === A ? 1000 : 3000);

		const closed = await run(sim, "casino.jackpot.deposit", C, {
			amountCents: 100,
			roundId: "round-0001",
		});
		expect(closed).toMatchObject({ code: "ROUND_CLOSED", status: "rejected" });
	});

	test("draw needs two entrants; one open round per server; limits", async () => {
		const sim = await createSimServer(app);
		await join(sim, [A, B], { credits: 600_000 });
		ok(
			await run(sim, "casino.jackpot.deposit", A, {
				amountCents: 500,
				roundId: "round-a",
			})
		);
		expect(
			await run(sim, "casino.jackpot.draw", null, { roundId: "round-a" })
		).toMatchObject({ code: "NOT_ENOUGH_ENTRANTS", status: "rejected" });
		expect(
			await run(sim, "casino.jackpot.deposit", B, {
				amountCents: 500,
				roundId: "round-b",
			})
		).toMatchObject({ code: "ROUND_MISMATCH", status: "rejected" });
		expect(
			await run(sim, "casino.jackpot.deposit", B, {
				amountCents: 500_001,
				roundId: "round-a",
			})
		).toMatchObject({ code: "INVALID_PAYLOAD", status: "rejected" });
		const res = await sim.request("GET", "/casino/jackpot/current");
		const current = (await res.json()) as JackpotCurrent;
		expect(current.round?.roundId).toBe("round-a");
		expect(current.round?.entries.map((e) => e.steamId)).toEqual([A]);
	});

	test("concurrent and lost-response delivery applies a deposit once", async () => {
		const sim = await createSimServer(app);
		await join(sim, [A]);
		sim.emit(
			"casino.jackpot.deposit",
			A,
			{ amountCents: 700, roundId: "round-cc" },
			IMM
		);
		await sim.flush({ concurrent: 4 });
		await sim.flush({ dropResponse: true });
		expect(await credits(A)).toBe(99_300);
		const round = await GameJackpotRoundModel.findOne({
			roundId: "round-cc",
		}).lean();
		expect(round?.entries).toHaveLength(1);
		expect(round?.totalCents).toBe(700);
		expect(
			await LedgerEntryModel.countDocuments({
				reason: "game:casino.jackpot.deposit",
			})
		).toBe(1);
	});
});
