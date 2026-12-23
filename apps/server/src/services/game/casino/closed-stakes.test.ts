// Closed credit stakes in game (#1770): a new jackpot deposit, duel with a bet
// or Towers run is refused and charges nothing; a duel for nothing starts, and
// games open since before are finished and paid.
import {
	afterAll,
	beforeAll,
	beforeEach,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";

import type { DuelCreateResult } from "@hype/game-contract";

import type { App } from "../../../app";
import { setValueStakesForTests } from "../../../lib/value-stakes";
import { clearGameDb, setupGameTests } from "../testing/setup";
import { createSimServer } from "../testing/sim";
import { credits, join, luckycoins, ok, run } from "./casino-test-helpers";

const A = "76561198000004321";
const B = "76561198000000001";

let app: App;

setDefaultTimeout(30_000);

beforeAll(async () => {
	app = await setupGameTests(["GameDuel", "GameJackpotRound", "GameTowerRun"]);
}, 120_000);
beforeEach(async () => {
	await clearGameDb();
	setValueStakesForTests(false);
});
afterAll(() => setValueStakesForTests(true));

const duel = (stakeCents: number) => ({
	choice: "heads",
	game: "coinflip",
	opponentSteamId: B,
	stakeCents,
});

test("a new stake is refused and nothing is charged", async () => {
	const sim = await createSimServer(app);
	await join(sim, [A, B]);
	const refused = { code: "STAKES_CLOSED", status: "rejected" };
	expect(
		await run(sim, "casino.jackpot.deposit", A, {
			amountCents: 1000,
			roundId: "round-0001",
		})
	).toMatchObject(refused);
	expect(await run(sim, "casino.duel.create", A, duel(500))).toMatchObject(
		refused
	);
	expect(
		await run(sim, "casino.towers.start", A, {
			difficulty: "easy",
			stakeCents: 1000,
		})
	).toMatchObject(refused);
	expect(await credits(A)).toBe(100_000);
	expect(await luckycoins(A)).toBe(100);
	ok(await run(sim, "casino.duel.create", A, duel(0)));
});

test("games open since before still finish", async () => {
	const sim = await createSimServer(app);
	await join(sim, [A, B]);
	setValueStakesForTests(true);
	const { duelId } = ok<DuelCreateResult>(
		await run(sim, "casino.duel.create", A, duel(500))
	);
	for (const steamId of [A, B]) {
		ok(
			// biome-ignore lint/performance/noAwaitInLoops: deposits in order
			await run(sim, "casino.jackpot.deposit", steamId, {
				amountCents: 1000,
				roundId: "round-0002",
			})
		);
	}
	setValueStakesForTests(false);
	ok(
		await run(sim, "casino.duel.accept", B, {
			challengerSteamId: A,
			choice: "tails",
			duelId,
		})
	);
	ok(await run(sim, "casino.jackpot.draw", null, { roundId: "round-0002" }));
	expect((await credits(A)) + (await credits(B))).toBe(200_000);
});
