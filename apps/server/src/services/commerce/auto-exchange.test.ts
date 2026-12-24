// Automatic exchange of gems for credits (#243): once per player and due
// time, by the rules of the Convert button, never against the player's will.
import { beforeEach, describe, expect, test } from "bun:test";
import type { AutoExchangeRule } from "@hype/contracts/auto-exchange";
import {
	AutoExchangeModel,
	AutoExchangeRunModel,
	BanModel,
	ExchangeOrderModel,
	NotificationModel,
	ProfileModel,
} from "@hype/db";

import { autoExchangeOf, saveAutoExchange } from "./auto-exchange";
import { runAutoExchanges } from "./auto-exchange-run";
import { SELL_GEM_CREDIT_CENTS } from "./constants";
import { sellGems } from "./exchange";
import {
	ledgerOf,
	makeUser,
	type Oid,
	profileOf,
	race,
	setupTestDb,
} from "./test-helpers";

setupTestDb("auto-exchange");

const at = (iso: string) => new Date(iso);
const START = at("2026-12-25T10:00:00Z");
const DUE = at("2026-12-25T12:00:30Z");
const NEXT_DAY = at("2026-12-26T12:00:30Z");
const DAILY: AutoExchangeRule = { hour: 12, kind: "daily" };

const turnOn = (
	userId: Oid,
	{
		keep = 0,
		now = START,
		rule = DAILY,
	}: { keep?: number; now?: Date; rule?: AutoExchangeRule } = {}
) =>
	saveAutoExchange(
		userId,
		{ keep, on: true, rateCents: SELL_GEM_CREDIT_CENTS, rule },
		now
	);

const notes = (userId: Oid) =>
	NotificationModel.find({ recipientId: userId }).sort({ _id: 1 }).lean();

const ban = async (userId: Oid) => {
	const profile = await profileOf(userId);
	await BanModel.create({
		permanent: true,
		reason: "test",
		servers: ["*"],
		steamId: profile?.steamId,
	});
};

beforeEach(async () => {
	await Promise.all([
		AutoExchangeModel.deleteMany({}),
		AutoExchangeRunModel.deleteMany({}),
		NotificationModel.deleteMany({}),
	]);
});

describe("the setting", () => {
	test("is off until the player turns it on", async () => {
		const userId = await makeUser({ gems: 100 });
		expect(await autoExchangeOf(userId)).toEqual({
			history: [],
			rateCents: SELL_GEM_CREDIT_CENTS,
			setting: null,
		});
		await saveAutoExchange(userId, { on: false });
		await runAutoExchanges(DUE);
		expect((await profileOf(userId))?.gems).toBe(100);
	});

	test("shows the rule and the next time", async () => {
		const userId = await makeUser();
		expect((await turnOn(userId, { keep: 50 })).setting).toEqual({
			keep: 50,
			nextRunAt: "2026-12-25T12:00:00.000Z",
			pausedReason: null,
			rule: DAILY,
			status: "on",
		});
	});

	test("a rate the player did not see is refused, and so is a banned player", async () => {
		const userId = await makeUser();
		await expect(
			saveAutoExchange(userId, {
				keep: 0,
				on: true,
				rateCents: SELL_GEM_CREDIT_CENTS + 1,
				rule: DAILY,
			})
		).rejects.toMatchObject({ code: "PRICE_CHANGED", status: 409 });
		await ban(userId);
		await expect(turnOn(userId)).rejects.toMatchObject({ code: "BANNED" });
		expect((await autoExchangeOf(userId)).setting).toBeNull();
	});
});

describe("a due exchange", () => {
	test("converts all above what is kept, at the button's rate, and says so", async () => {
		const userId = await makeUser({ gems: 340 });
		await turnOn(userId, { keep: 100 });
		await runAutoExchanges(at("2026-12-25T11:59:59Z"));
		expect((await profileOf(userId))?.gems).toBe(340);

		expect(await runAutoExchanges(DUE)).toMatchObject({ done: 1, errors: [] });
		const profile = await profileOf(userId);
		expect(profile?.gems).toBe(100);
		expect(profile?.credits).toBe(240 * SELL_GEM_CREDIT_CENTS);
		expect(await ledgerOf(userId, "exchange.sell")).toHaveLength(2);
		const orders = await ExchangeOrderModel.find({ userId }).lean();
		expect(orders).toMatchObject([{ amount: 240, type: "Sell Gems" }]);

		const view = await autoExchangeOf(userId);
		expect(view.history).toMatchObject([
			{ creditsCents: 7200, gems: 240, message: null, state: "done" },
		]);
		expect(view.setting?.nextRunAt).toBe("2026-12-26T12:00:00.000Z");
		const [note, ...rest] = await notes(userId);
		expect(rest).toEqual([]);
		expect(note).toMatchObject({ type: "exchange.auto.done" });
		expect(note?.message).toContain("240 gems into $72.00 credits");
	});

	test("runs once, however many passes there are at the same time", async () => {
		const userId = await makeUser({ gems: 100 });
		await turnOn(userId);
		await race(6, () => runAutoExchanges(DUE));
		await ProfileModel.updateOne({ userId }, { $set: { gems: 70 } });
		await runAutoExchanges(DUE);
		expect((await profileOf(userId))?.gems).toBe(70);
		expect(await ExchangeOrderModel.countDocuments({ userId })).toBe(1);
		expect(await AutoExchangeRunModel.countDocuments({ userId })).toBe(1);
		expect(await notes(userId)).toHaveLength(1);
	});

	test("a due time with a run is never done again, even if it is due again", async () => {
		const userId = await makeUser({ gems: 100 });
		await turnOn(userId);
		await runAutoExchanges(DUE);
		await ProfileModel.updateOne({ userId }, { $set: { gems: 70 } });
		await AutoExchangeModel.updateOne(
			{ userId },
			{ $set: { nextRunAt: at("2026-12-25T12:00:00Z") } }
		);
		expect(await runAutoExchanges(DUE)).toMatchObject({ done: 0, errors: [] });
		expect((await profileOf(userId))?.gems).toBe(70);
		expect((await autoExchangeOf(userId)).setting?.nextRunAt).toBe(
			"2026-12-26T12:00:00.000Z"
		);
	});

	test("missed days are made up for once, not once per day", async () => {
		const userId = await makeUser({ gems: 100 });
		await turnOn(userId);
		const late = at("2026-12-29T09:00:00Z");
		await runAutoExchanges(late);
		await runAutoExchanges(late);
		expect(await AutoExchangeRunModel.countDocuments({ userId })).toBe(1);
		expect((await autoExchangeOf(userId)).setting?.nextRunAt).toBe(
			"2026-12-29T12:00:00.000Z"
		);
	});

	test("with nothing above what is kept it is listed, without a notification", async () => {
		const userId = await makeUser({ gems: 80 });
		await turnOn(userId, { keep: 100 });
		expect(await runAutoExchanges(DUE)).toMatchObject({ skipped: 1 });
		expect((await profileOf(userId))?.gems).toBe(80);
		const view = await autoExchangeOf(userId);
		expect(view.history).toMatchObject([
			{ message: "You had no gems above the 100 you keep.", state: "skipped" },
		]);
		expect(await notes(userId)).toEqual([]);
	});

	test("nothing happens once it is turned off", async () => {
		const userId = await makeUser({ gems: 100 });
		await turnOn(userId);
		const { setting } = await saveAutoExchange(userId, { on: false });
		expect(setting).toMatchObject({ nextRunAt: null, status: "off" });
		await runAutoExchanges(DUE);
		expect((await profileOf(userId))?.gems).toBe(100);
	});
});

describe("when I have enough gems", () => {
	const rule: AutoExchangeRule = { kind: "threshold", threshold: 100 };

	test("waits for the gems, then converts at most once an hour", async () => {
		const userId = await makeUser({ gems: 99 });
		const { setting } = await turnOn(userId, { keep: 20, rule });
		expect(setting?.nextRunAt).toBeNull();
		await runAutoExchanges(DUE);
		expect(await AutoExchangeRunModel.countDocuments({ userId })).toBe(0);

		await ProfileModel.updateOne({ userId }, { $set: { gems: 100 } });
		await runAutoExchanges(DUE);
		expect((await profileOf(userId))?.gems).toBe(20);

		await ProfileModel.updateOne({ userId }, { $set: { gems: 500 } });
		await runAutoExchanges(at("2026-12-25T12:30:00Z"));
		// Off and on again does not get around the hour.
		await saveAutoExchange(userId, { on: false });
		await turnOn(userId, { keep: 20, now: at("2026-12-25T12:31:00Z"), rule });
		await runAutoExchanges(at("2026-12-25T12:35:00Z"));
		expect((await profileOf(userId))?.gems).toBe(500);
		await runAutoExchanges(at("2026-12-25T13:00:30Z"));
		expect((await profileOf(userId))?.gems).toBe(20);
	});
});

describe("a refusal", () => {
	test("converts nothing, says why, and pauses after three in a row", async () => {
		const userId = await makeUser({ gems: 100 });
		const other = await makeUser({ gems: 100 });
		await turnOn(userId);
		await turnOn(other);
		await ban(userId);
		// The other player's exchange goes on.
		expect(await runAutoExchanges(DUE)).toMatchObject({ done: 1, refused: 1 });
		await runAutoExchanges(NEXT_DAY);
		expect((await autoExchangeOf(userId)).setting?.status).toBe("on");
		const last = at("2026-12-27T12:00:30Z");
		expect(await runAutoExchanges(last)).toMatchObject({ paused: 1 });

		const { history, setting } = await autoExchangeOf(userId);
		expect(setting).toMatchObject({ nextRunAt: null, status: "paused" });
		expect(setting?.pausedReason).toContain("banned");
		expect(history.map((run) => run.state)).toEqual([
			"refused",
			"refused",
			"refused",
		]);
		expect((await notes(userId)).map((note) => note.type)).toEqual([
			"exchange.auto.refused",
			"exchange.auto.refused",
			"exchange.auto.paused",
		]);
		expect((await profileOf(userId))?.gems).toBe(100);
		expect(await ExchangeOrderModel.countDocuments({ userId })).toBe(0);
	});

	test("a gem worth less than agreed pauses it at once", async () => {
		const userId = await makeUser({ gems: 100 });
		await turnOn(userId);
		await AutoExchangeModel.updateOne(
			{ userId },
			{ $set: { rateCents: SELL_GEM_CREDIT_CENTS + 1 } }
		);
		expect(await runAutoExchanges(DUE)).toMatchObject({ paused: 1 });
		expect((await profileOf(userId))?.gems).toBe(100);
	});

	test("an exchange that worked starts the count again", async () => {
		const userId = await makeUser({ gems: 100 });
		await turnOn(userId);
		await AutoExchangeModel.updateOne({ userId }, { $set: { refusals: 2 } });
		await runAutoExchanges(DUE);
		const row = await AutoExchangeModel.findOne({ userId }).lean();
		expect(row?.refusals).toBe(0);
	});
});

test("the button still converts on its own", async () => {
	const userId = await makeUser({ gems: 100 });
	await turnOn(userId);
	await sellGems(userId, 40, crypto.randomUUID());
	await runAutoExchanges(DUE);
	expect((await profileOf(userId))?.credits).toBe(100 * SELL_GEM_CREDIT_CENTS);
	expect(await ExchangeOrderModel.countDocuments({ userId })).toBe(2);
});
