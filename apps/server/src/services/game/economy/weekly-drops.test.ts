// The weekly item drops (#157): a player behind an even pace over their active
// play time gets the next timer drop for sure, AFK time and other weeks do not
// count, the setting turns it off, the hourly cap and the budgets come first,
// one notice a week, and never two for one step: not on a repeat, not from two
// servers at the same moment.
//
// Run: bun test src/services/game/economy/weekly-drops.test.ts
import { beforeEach, describe, expect, test } from "bun:test";
import { DAY_MS, utcDay, utcWeek, utcWeekStart } from "@hype/contracts/utc-day";
import { WEEKLY_DROPS_DEFAULT } from "@hype/contracts/weekly-drops";
import {
	GameEventModel,
	GamePlayerStateModel,
	GamePlaytimeDayModel,
	GameServerBudgetModel,
	InventoryItemModel,
	NotificationModel,
	SERVERS_CONFIG_KEY,
	ServersConfigModel,
	StoreItemModel,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";
import { DEFAULT_BUDGETS, type LootResult } from "@hype/game-contract";

import { hourOf } from "../core/budgets";
import type { EventCtx } from "../core/registry";
import type { SimServer } from "../testing/sim";
import {
	A,
	joined,
	loot,
	profileOf,
	serverCtx,
	setupEconomyTests,
	simServer,
} from "./economy.fixtures";
import {
	countWeeklyDrops,
	sureTimerRoll,
	weeklyDropIsDue,
	weeklyDropsOf,
} from "./weekly-drops";

setupEconomyTests();

const HOUR = 3600;
/** Active play in which all drops of the week are due. */
const ALL_DUE = 14 * HOUR;
const TIMER = { kind: "item", source: "timer" };
const lastWeek = () => new Date(utcWeekStart(new Date()).getTime() - DAY_MS);

/** Whatever the timer rolls is in this catalog: a roll that hits gives one item. */
beforeEach(async () => {
	await StoreItemModel.insertMany([
		{ name: "Pumpkin Bomb", quality: "Common", type: "Consumable" },
		{ name: "Card: Medic", quality: "Common", type: "Trading Card" },
		...["Common", "Uncommon", "Rare", "Epic", "Legendary"].map((quality) => ({
			name: `${quality} Hat`,
			price: 500,
			quality,
			type: "Cosmetic",
		})),
	]);
});

/** A server with player A on it. */
async function playing(): Promise<SimServer> {
	const sim = await simServer();
	await joined(sim, A);
	return sim;
}

/** Player A played this long on the day of `at`. */
const played = (active: number, at = new Date(), afk = 0) =>
	GamePlaytimeDayModel.create({
		active,
		afk,
		day: utcDay(at),
		expiresAt: new Date(at.getTime() + 40 * DAY_MS),
		steamId: A,
		total: active + afk,
	});

const setGoal = (weeklyDrops: number) =>
	ServersConfigModel.updateOne(
		{ key: SERVERS_CONFIG_KEY },
		{ $set: { weeklyDrops } },
		{ upsert: true }
	);

const setCount = (count: number, week = utcWeek(new Date())) =>
	GamePlayerStateModel.updateOne(
		{ steamId: A },
		{ $set: { "accrual.weeklyDrops": { count, week } } },
		{ upsert: true }
	);

async function storedCount() {
	const state = await GamePlayerStateModel.findOne({ steamId: A }).lean<{
		accrual?: { weeklyDrops?: { count: number; week: string } };
	}>();
	return state?.accrual?.weeklyDrops ?? null;
}

const itemsOfA = async () =>
	InventoryItemModel.countDocuments({ userId: (await profileOf(A))?.userId });

const noticesOfA = async () =>
	NotificationModel.countDocuments({
		recipientId: (await profileOf(A))?.userId,
		type: "drops.weekly",
	});

const sureDrops = () =>
	GameEventModel.countDocuments({ "extra.weeklyDrop": true });

/** Run `fn` as the handler of a game event of A on `sim`. */
async function asEvent<T>(
	sim: SimServer,
	fn: (ctx: EventCtx) => Promise<T>,
	fields: Partial<EventCtx> = {}
): Promise<T> {
	const server = await serverCtx(sim);
	const userId = (await profileOf(A))?.userId;
	return await withTransaction((session) =>
		fn({
			receivedAt: new Date(),
			server,
			session,
			steamId: A,
			userId,
			...fields,
		} as unknown as EventCtx)
	);
}

const isDue = (sim: SimServer, fields?: Partial<EventCtx>) =>
	asEvent(sim, weeklyDropIsDue, fields);

/** One timer event of A: what it gave. */
async function timer(sim: SimServer) {
	const row = loot(sim, A, TIMER);
	const { results } = await sim.flush();
	return results.get(sim.eventId(row.seq));
}

describe("the pace", () => {
	test("a player behind it gets the next timer drop for sure, one ahead does not", async () => {
		const sim = await playing();
		await played(2 * HOUR - 1);
		expect(await isDue(sim)).toBe(false);
		await GamePlaytimeDayModel.updateOne(
			{ steamId: A },
			{ $set: { active: 2 * HOUR } }
		);
		expect(await isDue(sim)).toBe(true);
		const answer = await timer(sim);
		expect(answer?.status).toBe("applied");
		const given = answer?.result as LootResult;
		expect(given.granted.items).toHaveLength(1);
		expect(given.skipped).toBeUndefined();
		expect(await itemsOfA()).toBe(1);
		expect(await storedCount()).toEqual({
			count: 1,
			week: utcWeek(new Date()),
		});
		expect(await isDue(sim)).toBe(false);
	});

	test("ends at the goal, however long the player plays", async () => {
		const sim = await playing();
		await played(5 * ALL_DUE);
		await setCount(WEEKLY_DROPS_DEFAULT - 1);
		expect(await isDue(sim)).toBe(true);
		await setCount(WEEKLY_DROPS_DEFAULT);
		expect(await isDue(sim)).toBe(false);
	});

	test("AFK time does not count", async () => {
		const sim = await playing();
		await played(2 * HOUR - 1, new Date(), 20 * HOUR);
		expect(await isDue(sim)).toBe(false);
	});

	test("nothing is sure for play a server of somebody else reports", async () => {
		const sim = await playing();
		await played(ALL_DUE);
		const server = await serverCtx(sim);
		expect(await isDue(sim)).toBe(true);
		expect(
			await isDue(sim, { server: { ...server, trust: "community" } })
		).toBe(false);
	});

	test("a sure drop is an item or a card, as often as the timer gives either", () => {
		const seen: [number, number][] = [];
		const draw = (value: number) => (min: number, max: number) => {
			seen.push([min, max]);
			return value;
		};
		// 1/30, then 1/15 of the other 29/30: 15 to 29.
		expect(sureTimerRoll(false, draw(14))).toBe("item");
		expect(sureTimerRoll(false, draw(15))).toBe("card");
		// 1/20, then 1/10 of the other 19/20: 10 to 19.
		expect(sureTimerRoll(true, draw(9))).toBe("item");
		expect(sureTimerRoll(true, draw(10))).toBe("card");
		expect(seen).toEqual([
			[0, 44],
			[0, 44],
			[0, 29],
			[0, 29],
		]);
	});
});

describe("the count", () => {
	test("has item drops too, and starts from the week's events without one", async () => {
		const sim = await playing();
		loot(sim, A, { kind: "item", source: "drop" });
		loot(sim, A, { kind: "item", source: "drop" });
		await sim.flush();
		expect((await storedCount())?.count).toBe(2);
		expect(await weeklyDropsOf(A)).toEqual({
			count: 2,
			goal: WEEKLY_DROPS_DEFAULT,
		});
		await GamePlayerStateModel.updateOne(
			{ steamId: A },
			{ $unset: { "accrual.weeklyDrops": "" } }
		);
		expect((await weeklyDropsOf(A)).count).toBe(2);
		loot(sim, A, { kind: "item", source: "drop" });
		await sim.flush();
		expect((await storedCount())?.count).toBe(3);
	});

	test("starts again on Monday, and last week's play is over", async () => {
		const sim = await playing();
		await setCount(5, utcWeek(lastWeek()));
		await played(ALL_DUE, lastWeek());
		expect((await weeklyDropsOf(A)).count).toBe(0);
		expect(await isDue(sim)).toBe(false);
		await played(2 * HOUR);
		expect(await isDue(sim)).toBe(true);
		await timer(sim);
		expect(await storedCount()).toEqual({
			count: 1,
			week: utcWeek(new Date()),
		});
	});

	test("an event of last week that comes late changes nothing", async () => {
		const sim = await playing();
		await played(ALL_DUE, lastWeek());
		await setCount(2);
		const late = { receivedAt: lastWeek() };
		expect(await isDue(sim, late)).toBe(false);
		await asEvent(sim, (ctx) => countWeeklyDrops(ctx, 1), late);
		expect(await storedCount()).toEqual({
			count: 2,
			week: utcWeek(new Date()),
		});
	});
});

describe("the setting", () => {
	test("0 turns it off: no sure drop, no notice, nothing on the site; the count goes on", async () => {
		const sim = await playing();
		await setGoal(0);
		await played(ALL_DUE);
		await setCount(WEEKLY_DROPS_DEFAULT - 1);
		expect(await isDue(sim)).toBe(false);
		loot(sim, A, { kind: "item", source: "drop" });
		await sim.flush();
		expect((await storedCount())?.count).toBe(WEEKLY_DROPS_DEFAULT);
		expect(await noticesOfA()).toBe(0);
		expect(await weeklyDropsOf(A)).toEqual({ count: 0, goal: 0 });
	});

	test("another number moves the pace with it", async () => {
		const sim = await playing();
		await setGoal(14);
		await played(HOUR);
		expect(await isDue(sim)).toBe(true);
	});

	test("the player hears once that they have them all", async () => {
		const sim = await playing();
		await setGoal(2);
		for (let drop = 0; drop < 3; drop += 1) {
			loot(sim, A, { kind: "item", source: "drop" });
		}
		await sim.flush();
		expect((await storedCount())?.count).toBe(3);
		expect(await noticesOfA()).toBe(1);
	});
});

describe("limits", () => {
	test("the hourly cap of the timer comes first", async () => {
		const sim = await playing();
		await played(ALL_DUE);
		const rows = Array.from({ length: 5 }, () => loot(sim, A, TIMER));
		const { results } = await sim.flush();
		const codes = rows.map(({ seq }) => results.get(sim.eventId(seq))?.code);
		expect(codes.filter((code) => code === "LOOT_CAP")).toHaveLength(1);
		// Far behind the pace, so each of the four gave one.
		expect(await itemsOfA()).toBe(4);
		expect((await storedCount())?.count).toBe(4);
	});

	test("a full item budget holds the drop, and the count with it", async () => {
		const sim = await playing();
		await played(ALL_DUE);
		const hour = hourOf(new Date()).getTime();
		await GameServerBudgetModel.deleteMany({ serverId: sim.serverId });
		await GameServerBudgetModel.insertMany(
			[hour, hour + HOUR * 1000].map((at) => ({
				hour: new Date(at),
				itemsOut: DEFAULT_BUDGETS.official.itemsOut,
				serverId: sim.serverId,
			}))
		);
		expect((await timer(sim))?.code).toBe("BUDGET_HELD");
		expect(await itemsOfA()).toBe(0);
		expect(await storedCount()).toBeNull();
	});
});

describe("never two for one step", () => {
	test("the same event sent many times gives and counts once", async () => {
		const sim = await playing();
		await played(2 * HOUR);
		loot(sim, A, TIMER);
		await sim.flush({ concurrent: 4 });
		await sim.drain();
		expect(await itemsOfA()).toBe(1);
		expect((await storedCount())?.count).toBe(1);
	});

	test("of two servers that ask at the same moment one gives it", async () => {
		const sim = await playing();
		await played(2 * HOUR);
		// Without a row for the player yet, and with one.
		for (const start of [null, 0]) {
			// biome-ignore lint/performance/noAwaitInLoops: one case after the other
			await GamePlayerStateModel.deleteMany({ steamId: A });
			if (start !== null) {
				await setCount(start);
			}
			const ask = () =>
				asEvent(sim, async (ctx) => {
					const due = await weeklyDropIsDue(ctx);
					if (due) {
						await countWeeklyDrops(ctx, 1);
					}
					return due;
				});
			const answers = await Promise.all([ask(), ask(), ask()]);
			expect(answers.filter(Boolean)).toHaveLength(1);
			expect((await storedCount())?.count).toBe(1);
		}
	});

	test("two servers report the timer together: one sure drop, every item counted", async () => {
		const sim = await playing();
		const other = await simServer();
		other.connect(A);
		await other.drain();
		await played(2 * HOUR);
		loot(sim, A, TIMER);
		loot(other, A, TIMER);
		await Promise.all([sim.flush(), other.flush()]);
		await Promise.all([sim.drain(), other.drain()]);
		// The second one can still roll an item by chance.
		const items = await itemsOfA();
		expect(items).toBeGreaterThanOrEqual(1);
		expect((await storedCount())?.count).toBe(items);
		expect(await sureDrops()).toBeLessThanOrEqual(1);
	});
});
