// Closed item stakes (#1770): the routes refuse a new one and leave the items
// alone; every open one goes back to its owner once, whatever runs twice.
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	test,
} from "bun:test";

import {
	BankItemModel,
	CoinflipModel,
	InventoryItemModel,
	JackpotModel,
	NotificationModel,
} from "@hype/db";

import { expireCoinflips } from "../../jobs/pkg-coinflip";
import { fireTogether } from "../../jobs/test-helpers";
import { setValueStakesForTests } from "../../lib/value-stakes";
import { buildTestClient, errorCode } from "../casino/test-app";
import {
	clearCollections,
	makeUser,
	setupTestDb,
	type TestUser,
	testDbUrl,
} from "../casino/test-helpers";
import { createCoinflip, joinCoinflip } from "./coinflips";
import { depositToJackpot, drawDueRounds, ensureCurrentRound } from "./jackpot";
import { countOpenStakes, returnOpenStakes } from "./return-open-stakes";
import {
	clearInventory,
	inventoryOf,
	makeStakeItems,
} from "./stake-test-helpers";

process.env.DATABASE_URL = testDbUrl("return_open_stakes");
process.env.JOBS_ENABLED = "false";
const { coinflipRoutes } = await import("../../routes/coinflip");
const { post } = await buildTestClient("/api/coinflip", (app) => {
	app.route("/api/coinflip", coinflipRoutes);
});

setupTestDb("return_open_stakes");
beforeAll(() => setValueStakesForTests(false));
afterAll(() => setValueStakesForTests(true));
beforeEach(async () => {
	await clearCollections();
	await clearInventory();
});

const lines: { data?: Record<string, unknown>; message: string }[] = [];
const log = (message: string, data?: Record<string, unknown>) => {
	lines.push({ data, message });
};
beforeEach(() => {
	lines.length = 0;
});

const rowsOf = async (user: TestUser) =>
	(await inventoryOf(user)).map((r) => String(r._id)).sort();

const NOTHING_OPEN = {
	coinflipItems: 0,
	coinflips: 0,
	gameDuels: 0,
	gameJackpots: 0,
	gameTowers: 0,
	jackpotItems: 0,
	jackpotPlayers: 0,
};

describe("closed item stakes", () => {
	test("create, join and deposit are refused and take nothing", async () => {
		const host = await makeUser();
		const player = await makeUser();
		const flip = await createCoinflip(
			host,
			1,
			await makeStakeItems(host, [500])
		);
		const { round } = await ensureCurrentRound();
		const items = (await makeStakeItems(player, [500, 100])).sort();
		const refused = [
			await post("/coinflips", player.id, { items, side: 1 }),
			await post(`/coinflips/${flip.number}/join`, player.id, {
				items: [items[0]],
			}),
			await post(`/jackpot/rounds/${round}/deposit`, player.id, { items }),
		];
		for (const res of refused) {
			expect(res.status).toBe(409);
			// biome-ignore lint/performance/noAwaitInLoops: reads three small bodies
			expect(await errorCode(res)).toBe("STAKES_CLOSED");
		}
		expect(await rowsOf(player)).toEqual(items);
		expect(await CoinflipModel.countDocuments({})).toBe(1);
		// The host can still take their own back.
		const cancel = await post(`/coinflips/${flip.number}/cancel`, host.id, {});
		expect(cancel.status).toBe(200);
		expect(await inventoryOf(host)).toHaveLength(1);
	});

	test("parallel and repeated runs return each open stake once", async () => {
		const a = await makeUser();
		const b = await makeUser();
		const c = await makeUser();
		const aItems = (await makeStakeItems(a, [500, 250])).sort();
		const bItems = await makeStakeItems(b, [900]);
		const cItems = (await makeStakeItems(c, [100, 200, 300])).sort();
		await createCoinflip(a, 1, aItems);
		await createCoinflip(b, 2, bItems);
		const { round } = await ensureCurrentRound();
		await depositToJackpot(c, round, cItems);
		expect(await countOpenStakes()).toEqual({
			...NOTHING_OPEN,
			coinflipItems: 3,
			coinflips: 2,
			jackpotItems: 3,
			jackpotPlayers: 1,
		});

		const runs = await Promise.all([1, 2, 3].map(() => returnOpenStakes(log)));
		runs.push(await returnOpenStakes(log));
		expect(runs.reduce((n, r) => n + r.items, 0)).toBe(6);
		expect(runs.reduce((n, r) => n + r.coinflips, 0)).toBe(2);
		expect(runs.reduce((n, r) => n + r.jackpots, 0)).toBe(1);
		expect(lines).toHaveLength(3);

		// The same rows as before, nothing doubled, nothing still held.
		expect(await rowsOf(a)).toEqual(aItems);
		expect(await rowsOf(b)).toEqual(bItems);
		expect(await rowsOf(c)).toEqual(cItems);
		expect(await InventoryItemModel.countDocuments({})).toBe(6);
		expect(
			await BankItemModel.countDocuments({ deleted: false, locked: true })
		).toBe(0);
		expect(await countOpenStakes()).toEqual(NOTHING_OPEN);
		for (const user of [a, b, c]) {
			expect(
				// biome-ignore lint/performance/noAwaitInLoops: one count per player
				await NotificationModel.countDocuments({ recipientId: user.userId })
			).toBe(1);
		}
	});

	test("the hourly job returns them once, also when it fires twice", async () => {
		const host = await makeUser();
		const lone = await makeUser();
		const hostItems = await makeStakeItems(host, [500]);
		const loneItems = await makeStakeItems(lone, [900]);
		await createCoinflip(host, 1, hostItems);
		const { round } = await ensureCurrentRound();
		await depositToJackpot(lone, round, loneItems);

		await fireTogether(expireCoinflips);
		await fireTogether(expireCoinflips);

		expect(await rowsOf(host)).toEqual(hostItems);
		expect(await rowsOf(lone)).toEqual(loneItems);
		expect(await countOpenStakes()).toEqual(NOTHING_OPEN);
		expect(await NotificationModel.countDocuments({})).toBe(2);
	});

	test("a settled flip and a jackpot with two players are left alone", async () => {
		const a = await makeUser();
		const b = await makeUser();
		const flip = await createCoinflip(a, 1, await makeStakeItems(a, [500]));
		await joinCoinflip(b, flip.number, await makeStakeItems(b, [500]));
		const { _id, round } = await ensureCurrentRound();
		await depositToJackpot(a, round, await makeStakeItems(a, [100]));
		await depositToJackpot(b, round, await makeStakeItems(b, [100]));

		expect(await returnOpenStakes(log)).toEqual({
			coinflips: 0,
			items: 0,
			jackpots: 0,
		});
		expect((await CoinflipModel.findOne({}).lean())?.ended).toBe(true);
		// Its draw still comes.
		await JackpotModel.updateOne({ _id }, { $set: { drawAt: new Date(0) } });
		expect(await drawDueRounds()).toHaveLength(1);
		expect((await countOpenStakes()).jackpotPlayers).toBe(0);
	});
});
