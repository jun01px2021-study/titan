// Chance games only cost Lucky Coins, so nobody may be able to buy, trade or
// gift them (titantf/titan#1770): a Piñata, which the shop sells, gives none,
// and a new piece of code that moves them has to be named here first.
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { PINATA_GEMS } from "@hype/contracts/pinata";
import { GamePinataModel } from "@hype/db";
import type { LootResult } from "@hype/game-contract";
import {
	A,
	joined,
	loot,
	profileOf,
	setupEconomyTests,
	simServer,
} from "./economy.fixtures";

setupEconomyTests();

const SERVICES = join(import.meta.dir, "..", "..");

/** Every service that names the coins, and why that is fine. */
const KNOWN: Readonly<Record<string, string>> = {
	"admin/balance.ts": "staff corrections with a reason, logged and notified",
	"advent/pay.ts": "free Advent doors",
	"advent/plan.ts": "free Advent doors",
	"advent/views.ts": "free Advent doors",
	"casino/lottery-batch.ts": "tickets cost them",
	"casino/lottery-play.ts": "tickets cost them",
	"casino/lottery.ts": "tickets cost them, weekly reset",
	"casino/safe-batch.ts": "codes cost them",
	"casino/safe.ts": "codes cost them",
	"coinflip/escrow.ts": "stakes and wins between players of a game",
	"commerce/exchange.ts": "shows the balance",
	"commerce/ledger-opening.ts": "opening line of the ledger",
	"commerce/users.ts": "shows the balance",
	"discord-bot/holdings-schemas.ts": "shows the balance",
	"game/casino/common.ts": "stakes and wins between players of a game",
	"game/casino/duels.ts": "stakes and wins between players of a game",
	"game/casino/jackpot.ts": "stakes and wins between players of a game",
	"game/casino/towers.ts": "a run costs them",
	"game/core/budgets.ts": "daily limit per server",
	"game/core/rewards.ts": "the reward kernel",
	"game/economy/index.ts": "shows the balance",
	"game/economy/loot-rolls.ts": "gem pickups while playing",
	"game/economy/loot.ts": "gem pickups while playing",
	"game/economy/playtime.ts": "time on the servers",
	"game/economy/progress.ts": "rounds won",
	"game/player-menus/advent.ts": "names a free Advent reward",
	"game/player-menus/lottery.ts": "tickets cost them",
	"progression/hub/hub-parts.ts": "names a contract reward",
};

const TEST_CODE =
	/(?:\.test\.ts|test-helpers\.ts|test-table\.ts|\.fixtures\.ts|\/testing\.ts)$/u;

describe("Lucky Coins only come from playing (#1770)", () => {
	test("the gems of a Piñata give one gem each, never coins", async () => {
		const sim = await simServer();
		await joined(sim, A);
		const player = await profileOf(A);
		const before = player?.luckycoins ?? 0;
		const now = Date.now();
		await GamePinataModel.create({
			consumeEventId: "lucky-coins-free",
			gemsLeft: PINATA_GEMS,
			hungAt: new Date(now - 10_000),
			serverId: sim.serverId,
			settleAt: new Date(now + 600_000),
			steamId: A,
			userId: player?.userId,
			xpBadgesLeft: 0,
		});
		const rows = Array.from({ length: PINATA_GEMS }, () =>
			loot(sim, A, { kind: "gems", source: "pinata" })
		);
		const { results } = await sim.flush();
		for (const row of rows) {
			const result = results.get(sim.eventId(row.seq));
			expect(result?.status).toBe("applied");
			const granted = (result?.result as LootResult | undefined)?.granted;
			expect(granted?.luckycoins).toBe(0);
			expect(granted?.gems).toBe(1);
			expect(granted?.xp).toBe(0);
		}
		expect((await profileOf(A))?.luckycoins ?? 0).toBe(before);
	});

	test("no shop, market, trade or gift code names them", () => {
		const unknown = readdirSync(SERVICES, { encoding: "utf8", recursive: true })
			.map((path) => path.replaceAll("\\", "/"))
			.filter((path) => path.endsWith(".ts") && !TEST_CODE.test(path))
			.filter((path) =>
				readFileSync(join(SERVICES, path), "utf8").includes("luckycoins")
			)
			.filter((path) => !(path in KNOWN));
		expect(unknown).toEqual([]);
	});
});
