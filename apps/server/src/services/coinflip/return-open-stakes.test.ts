// Item stakes from before Lucky Coins (#1770): every open one goes back to its
// owner once, whatever runs twice, and games played with coins are left alone.
import { beforeEach, describe, expect, test } from "bun:test";

import {
	BankItemModel,
	CoinflipModel,
	InventoryItemModel,
	JackpotModel,
	NotificationModel,
} from "@hype/db";

import { expireCoinflips } from "../../jobs/pkg-coinflip";
import { fireTogether } from "../../jobs/test-helpers";
import {
	clearCollections,
	makeUser,
	profileOf,
	setupTestDb,
	type TestUser,
} from "../casino/test-helpers";
import { cancelCoinflip, createCoinflip, joinCoinflip } from "./coinflips";
import { depositToJackpot, drawDueRounds, ensureCurrentRound } from "./jackpot";
import { returnHeldCoins } from "./return-held-coins";
import { countOpenStakes, returnOpenStakes } from "./return-open-stakes";
import {
	clearInventory,
	enterRoundWithItems,
	inventoryOf,
	makeStakeItems,
	openItemFlip,
} from "./stake-test-helpers";

setupTestDb("return_open_stakes");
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

const coinsOf = async (user: TestUser) =>
	(await profileOf(user.id))?.luckycoins;

const NOTHING_OPEN = {
	coinflipItems: 0,
	coinflips: 0,
	gameDuels: 0,
	gameJackpots: 0,
	gameTowers: 0,
	jackpotItems: 0,
	jackpotPlayers: 0,
};

describe("item stakes from before", () => {
	test("parallel and repeated runs return each open stake once", async () => {
		const a = await makeUser();
		const b = await makeUser();
		const c = await makeUser();
		const aItems = (await makeStakeItems(a, [500, 250])).sort();
		const bItems = await makeStakeItems(b, [900]);
		const cItems = (await makeStakeItems(c, [100, 200, 300])).sort();
		await openItemFlip(a, 1, aItems);
		await openItemFlip(b, 2, bItems);
		const { _id } = await ensureCurrentRound();
		await enterRoundWithItems(c, _id, cItems);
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
		await openItemFlip(host, 1, hostItems);
		const { _id } = await ensureCurrentRound();
		await enterRoundWithItems(lone, _id, loneItems);

		await fireTogether(expireCoinflips);
		await fireTogether(expireCoinflips);

		expect(await rowsOf(host)).toEqual(hostItems);
		expect(await rowsOf(lone)).toEqual(loneItems);
		expect(await countOpenStakes()).toEqual(NOTHING_OPEN);
		expect(await NotificationModel.countDocuments({})).toBe(2);
	});

	test("the host can still take their own back", async () => {
		const host = await makeUser();
		const items = await makeStakeItems(host, [500]);
		const number = await openItemFlip(host, 1, items);
		expect(await cancelCoinflip(host, number)).toEqual({
			coins: 0,
			items: 1,
			number,
		});
		expect(await rowsOf(host)).toEqual(items);
	});

	test("a jackpot with two players is left to its draw", async () => {
		const a = await makeUser();
		const b = await makeUser();
		const { _id } = await ensureCurrentRound();
		await enterRoundWithItems(a, _id, await makeStakeItems(a, [100]));
		await enterRoundWithItems(b, _id, await makeStakeItems(b, [100]));
		expect((await returnOpenStakes(log)).jackpots).toBe(0);
		await JackpotModel.updateOne({ _id }, { $set: { drawAt: new Date(0) } });
		expect(await drawDueRounds()).toHaveLength(1);
		expect((await countOpenStakes()).jackpotPlayers).toBe(0);
	});
});

describe("games played with Lucky Coins", () => {
	test("the return of item stakes leaves them open", async () => {
		const host = await makeUser({ luckycoins: 100 });
		const lone = await makeUser({ luckycoins: 100 });
		await createCoinflip(host, 1, 60);
		const { round } = await ensureCurrentRound();
		await depositToJackpot(lone, round, 70);
		expect(await returnOpenStakes(log)).toEqual({
			coinflips: 0,
			items: 0,
			jackpots: 0,
		});
		expect(await countOpenStakes()).toEqual(NOTHING_OPEN);
		expect(await CoinflipModel.countDocuments({ ended: false })).toBe(1);
		expect(await coinsOf(host)).toBe(40);
		expect(await coinsOf(lone)).toBe(30);
	});

	test("the weekly reset ends them and returns each stake once", async () => {
		const players = await Promise.all(
			[1, 2, 3].map(() => makeUser({ luckycoins: 100 }))
		);
		const [a, b, c] = players as [TestUser, TestUser, TestUser];
		await createCoinflip(a, 1, 60);
		// A flip that is over is over.
		const done = await createCoinflip(c, 1, 10);
		await joinCoinflip(b, done.number, 10);
		const { _id, round } = await ensureCurrentRound();
		await depositToJackpot(b, round, 20);
		await depositToJackpot(c, round, 30);

		const ended = await Promise.all([returnHeldCoins(), returnHeldCoins()]);
		expect(ended[0] + ended[1]).toBe(2);
		expect(await returnHeldCoins()).toBe(0);
		expect(await coinsOf(a)).toBe(100);
		const others = ((await coinsOf(b)) ?? 0) + ((await coinsOf(c)) ?? 0);
		expect(others).toBe(200);
		expect(await CoinflipModel.countDocuments({ ended: false })).toBe(0);
		expect(await JackpotModel.findById(_id).lean()).toMatchObject({
			coins: 0,
			ended: false,
			participants: [],
		});
	});
});
