// The level-up rewards missed before #1701, paid back once per level: the
// levels are read off the XP rows, a second or a parallel run pays nothing.
//
// Run: TEST_DATABASE_URL=mongodb://127.0.0.1:27017/hype_test_game_economy?replicaSet=rs0 \
//      bun test src/services/game/economy/levelup-payback.test.ts
import { describe, expect, test } from "bun:test";
import {
	FoundEntryModel,
	GameEventModel,
	ItemHistoryModel,
	LedgerEntryModel,
	mongoose,
	NotificationModel,
	RebirthModel,
	XpEntryModel,
} from "@hype/db";

import {
	A,
	B,
	joined,
	profileOf,
	seedChests,
	setupEconomyTests,
	simServer,
} from "./economy.fixtures";
import { missedLevels } from "./levelup-missed";
import {
	LEVEL_PAYBACK_NOTICE,
	LEVEL_PAYBACK_REASON,
	levelRanges,
	paybackMessage,
	payMissedLevels,
} from "./levelup-payback";

setupEconomyTests();

const AT = new Date("2026-12-20T12:00:00Z");
const UNTIL = new Date("2026-12-21T00:00:00Z");
const LIMIT = 10_000_000;

const xpRow = (balanceAfter: number, delta: number) => ({
	_id: new mongoose.Types.ObjectId(),
	balanceAfter,
	createdAt: AT,
	delta,
});

async function userIdOf(steamId: string) {
	const profile = await profileOf(steamId);
	if (!profile?.userId) {
		throw new Error("no profile");
	}
	return profile.userId;
}

/** A crossing as the old code left it: its XP row and one wallet row. */
async function crossing(
	steamId: string,
	balanceAfter: number,
	delta: number,
	createdAt: Date = AT
) {
	const userId = await userIdOf(steamId);
	const refId = String(new mongoose.Types.ObjectId());
	await XpEntryModel.create({
		balanceAfter,
		createdAt,
		delta,
		reason: "game:quests.completed",
		refId,
		refType: "GameEvent",
		userId,
	});
	await LedgerEntryModel.create({
		balanceAfter: 100,
		currency: "credits",
		delta: 100,
		reason: "game:levelUp",
		refId,
		refType: "GameEvent",
		userId,
	});
	return refId;
}

async function stateOf(steamId: string) {
	const userId = await userIdOf(steamId);
	const [chests, found, notices, rows] = await Promise.all([
		ItemHistoryModel.countDocuments({ holderId: userId, refType: "XpEntry" }),
		FoundEntryModel.countDocuments({ method: "reward", seenAt: null, userId }),
		NotificationModel.find({
			recipientId: userId,
			type: LEVEL_PAYBACK_NOTICE,
		}).lean(),
		LedgerEntryModel.find({ reason: LEVEL_PAYBACK_REASON, userId }).lean(),
	]);
	return { chests, found, notices, rows };
}

const run = (write: boolean, skip: string[] = []) =>
	payMissedLevels({ maxCents: LIMIT, skip, until: UNTIL, write });

describe("the levels a grant missed", () => {
	test("every level between the first and the last", () => {
		// 5,000 XP is level 5, 9,000 XP level 9.
		const missed = missedLevels(xpRow(9000, 4000), []);
		expect(missed.map((one) => one.level)).toEqual([6, 7, 8]);
		expect(missedLevels(xpRow(6000, 1000), [])).toEqual([]);
		expect(missedLevels(xpRow(9000, 500), [])).toEqual([]);
	});

	test("the shown level counts from the rebirths before it", () => {
		const before = { at: new Date("2026-12-19T00:00:00Z"), spentXp: 100_000 };
		const after = { at: new Date("2026-12-22T00:00:00Z"), spentXp: 5000 };
		const missed = missedLevels(xpRow(209_000, 4000), [
			{ ...before, to: 1 },
			{ ...before, to: 2 },
			{ ...after, to: 3 },
		]);
		expect(missed.map((one) => one.level)).toEqual([6, 7, 8]);
		expect(missed.every((one) => one.rebirths === 2)).toBe(true);
	});

	test("the levels in words", () => {
		expect(levelRanges([20])).toBe("20");
		expect(levelRanges([15, 12, 13, 14, 20])).toBe("12 to 15 and 20");
		expect(levelRanges([2, 4, 6, 8, 10, 12])).toBe("2 to 12, 6 in all");
	});

	test("the message names the levels, the credits and the chests", () => {
		const text = paybackMessage([
			{ delta: 1000, meta: { chest: "Common", level: 7, rebirths: 0 } },
			{ delta: 550, meta: { chest: "Rare", level: 8, rebirths: 0 } },
		]);
		expect(text).toContain("(7 to 8) are paid now");
		expect(text).toContain("$15.50 in credits and 2 chests (1 Rare, 1 Common)");
	});
});

describe("paying them back", () => {
	test("once per level, with new chests and one notification", async () => {
		await seedChests();
		await joined(await simServer(), A, B);
		await crossing(A, 9000, 4000);
		await crossing(A, 14_000, 3000);
		await crossing(B, 9000, 1000);
		const credits = (await profileOf(A))?.credits ?? 0;

		const dry = await run(false);
		expect(dry).toMatchObject({ levels: 5, notified: 0, players: 1 });
		expect((await stateOf(A)).rows).toHaveLength(0);

		const paid = await run(true);
		expect(paid).toMatchObject({
			failed: 0,
			levels: 5,
			notified: 1,
			players: 1,
		});
		const state = await stateOf(A);
		expect(
			state.rows
				.map((row) => (row.meta as { level: number }).level)
				.sort((a, b) => a - b)
		).toEqual([6, 7, 8, 12, 13]);
		const cents = state.rows.reduce((sum, row) => sum + row.delta, 0);
		expect(cents).toBe(paid.cents);
		expect((await profileOf(A))?.credits).toBe(credits + cents);
		expect(state.chests).toBe(5);
		expect(state.found).toBe(5);
		expect(state.notices).toHaveLength(1);
		expect(state.notices[0]?.message).toContain("(6 to 8 and 12 to 13)");
		expect((await stateOf(B)).rows).toHaveLength(0);

		const again = await run(true);
		expect(again).toMatchObject({
			levels: 0,
			levelsPaidBefore: 5,
			notified: 0,
			players: 0,
		});
		const same = await stateOf(A);
		expect(same.rows).toHaveLength(5);
		expect(same.chests).toBe(5);
		expect(same.notices).toHaveLength(1);
	});

	test("two runs at the same time pay each level once", async () => {
		await seedChests();
		await joined(await simServer(), A);
		// Level 5 to 65: more levels than one transaction pays.
		await crossing(A, 825_000, 820_000);
		await Promise.all([run(true), run(true)]);
		const state = await stateOf(A);
		const levels = state.rows.map(
			(row) => (row.meta as { level: number }).level
		);
		expect(levels).toHaveLength(59);
		expect(new Set(levels).size).toBe(59);
		expect(state.chests).toBe(59);
		expect(state.notices).toHaveLength(1);
	});

	test("leaves out jumps already paid in full, later ones and held players", async () => {
		await seedChests();
		await joined(await simServer(), A, B);
		const whole = await crossing(A, 9000, 4000);
		await GameEventModel.collection.insertOne({
			_id: new mongoose.Types.ObjectId(whole),
			extra: { levelUpPays: [] },
			installId: "test",
			seq: 1,
		});
		await crossing(A, 14_000, 3000, new Date("2026-12-22T00:00:00Z"));
		await crossing(B, 9000, 4000);
		const held = String(await userIdOf(B));
		expect(await run(true, [held])).toMatchObject({
			levels: 0,
			players: 0,
			skipped: 1,
		});
	});

	test("stops before the first payment above the limit", async () => {
		await seedChests();
		await joined(await simServer(), A);
		await crossing(A, 9000, 4000);
		await expect(
			payMissedLevels({ maxCents: 100, until: UNTIL, write: true })
		).rejects.toThrow("nothing was paid");
		expect((await stateOf(A)).rows).toHaveLength(0);
	});

	test("a rebirth raises the credits by its perks", async () => {
		await seedChests();
		await joined(await simServer(), A);
		const userId = await userIdOf(A);
		await RebirthModel.create({
			at: new Date("2026-12-19T00:00:00Z"),
			boost: 2,
			chests: 1,
			from: 14,
			levelAfter: 1,
			levelBefore: 100,
			score: 100_000,
			spentXp: 100_000,
			steamId: A,
			to: 15,
			userId,
		});
		await crossing(A, 109_000, 4000);
		await run(true);
		const { rows } = await stateOf(A);
		expect(rows).toHaveLength(3);
		// R15: at least $5, and 11% more.
		expect(rows.every((row) => row.delta >= 555)).toBe(true);
	});
});
