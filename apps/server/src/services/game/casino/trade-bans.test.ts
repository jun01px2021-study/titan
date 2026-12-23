// A trade ban in the games for credits (#1695): no jackpot deposit, no duel with
// a stake, no placing or claiming of bounties.
import {
	beforeAll,
	beforeEach,
	describe,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";
import { GameJackpotRoundModel, ProfileModel, TradeBanModel } from "@hype/db";
import type { BountyClaimResult, DuelCreateResult } from "@hype/game-contract";

import type { App } from "../../../app";
import { giveTestTradeBan } from "../../commerce/testing/trade-standing";
import { clearGameDb, setupGameTests } from "../testing/setup";
import { createSimServer } from "../testing/sim";
import { credits, join, ok, run } from "./casino-test-helpers";

const A = "76561198000004321";
const B = "76561198000000001";
const C = "76561198000000002";
const D = "76561198000000003";

let app: App;

// Cold runs build indexes and replica-set transactions; keep each test well clear of 5 s.
setDefaultTimeout(30_000);

beforeAll(async () => {
	app = await setupGameTests(["GameBounty", "GameDuel", "GameJackpotRound"]);
}, 120_000);

beforeEach(async () => {
	await clearGameDb();
});

/** Give a player who joined a trade ban without an end date. */
async function tradeBan(steamId: string) {
	const profile = await ProfileModel.findOne({ steamId }, { userId: 1 }).lean();
	if (!profile) {
		throw new Error(`no profile ${steamId}`);
	}
	await giveTestTradeBan(profile.userId, steamId);
}

describe("a trade ban in games for credits", () => {
	test("no jackpot deposit", async () => {
		const sim = await createSimServer(app);
		await join(sim, [A]);
		await tradeBan(A);
		expect(
			await run(sim, "casino.jackpot.deposit", A, {
				amountCents: 1000,
				roundId: crypto.randomUUID(),
			})
		).toMatchObject({ code: "TRADE_BANNED", status: "rejected" });
		expect(await credits(A)).toBe(100_000);
		expect(await GameJackpotRoundModel.countDocuments()).toBe(0);
	});

	test("a duel for credits is refused to both sides, one for nothing is not", async () => {
		const sim = await createSimServer(app);
		await join(sim, [A, B, C, D]);
		const create = (who: string, opponentSteamId: string, stakeCents: number) =>
			run(sim, "casino.duel.create", who, {
				choice: "heads",
				game: "coinflip",
				opponentSteamId,
				stakeCents,
			});
		const accept = (who: string, challengerSteamId: string, duelId: string) =>
			run(sim, "casino.duel.accept", who, {
				challengerSteamId,
				choice: "tails",
				duelId,
			});
		const toBanned = ok<DuelCreateResult>(await create(B, A, 1000));
		await tradeBan(A);
		expect(await accept(A, B, toBanned.duelId)).toMatchObject({
			code: "TRADE_BANNED",
			status: "rejected",
		});
		expect(await create(A, C, 1000)).toMatchObject({
			code: "TRADE_BANNED",
			status: "rejected",
		});
		const fromBanned = ok<DuelCreateResult>(await create(C, D, 1000));
		await tradeBan(C);
		expect(await accept(D, C, fromBanned.duelId)).toMatchObject({
			code: "PARTNER_BANNED",
			status: "rejected",
		});
		expect(await credits(D)).toBe(100_000);
		await TradeBanModel.deleteMany({});
		ok(await accept(D, C, fromBanned.duelId));
		await tradeBan(C);
		ok(await create(C, D, 0));
	});

	test("bounties: no placing, no claiming, and the bounties of the banned wait", async () => {
		const sim = await createSimServer(app);
		await join(sim, [A, B, C, D]);
		const place = (who: string, amountCents: number) =>
			run(sim, "casino.bounty.place", who, { amountCents, targetSteamId: C });
		ok(await place(A, 1500));
		ok(await place(B, 500));
		await tradeBan(A);
		expect(await place(A, 100)).toMatchObject({
			code: "TRADE_BANNED",
			status: "rejected",
		});
		expect(
			await run(sim, "casino.bounty.claim", A, { victimSteamId: C })
		).toMatchObject({ code: "TRADE_BANNED", status: "rejected" });
		const claim = ok<BountyClaimResult>(
			await run(sim, "casino.bounty.claim", D, { victimSteamId: C })
		);
		expect(claim).toMatchObject({ bounties: 1, claimedCents: 500 });
		expect(
			await run(sim, "casino.bounty.claim", D, { victimSteamId: C })
		).toMatchObject({ code: "NO_BOUNTY", status: "rejected" });
		await TradeBanModel.deleteMany({});
		const later = ok<BountyClaimResult>(
			await run(sim, "casino.bounty.claim", D, { victimSteamId: C })
		);
		expect(later.claimedCents).toBe(1500);
		expect(await credits(D)).toBe(102_000);
	});
});
