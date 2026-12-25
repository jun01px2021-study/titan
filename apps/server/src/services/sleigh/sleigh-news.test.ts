// What Smissmas Sleigh Run tells a player outside its own page: the card of
// the arcade page, the "!" for today's route and the "New" mark on opening day
// (#2046). All of it only in December.
import { beforeEach, describe, expect, test } from "bun:test";
import { sleighDay } from "@hype/contracts/sleigh-season";
import { SleighBestModel } from "@hype/db";

import { sleighStatus } from "../arcade/overview-open";
import { type Oid, setupTestDb } from "../commerce/test-helpers";
import { player } from "../farm/test-helpers";
import { clearCache } from "../stats/cache";
import { sleighTodo } from "../whats-new/arcade-lists";
import { sleighOpening } from "../whats-new/more-lists";
import { SEASON } from "./board";

setupTestDb("sleigh_news");
beforeEach(async () => {
	clearCache("arcade:overview:");
	await SleighBestModel.deleteMany({});
});

const NOW = new Date("2026-12-25T10:00:00Z");
const TOMORROW = new Date("2026-12-26T00:00:00Z");
const JANUARY = new Date("2027-01-01T00:00:00Z");
const TODAY = sleighDay(NOW);

const best = (userId: Oid, day: number, score: number) =>
	SleighBestModel.create({
		day,
		delivered: 10,
		perfect: 5,
		reachedAt: NOW,
		runId: userId,
		score,
		userId,
		year: 2026,
	});
/** A new player, by id. */
const pilot = async () => (await player()).userId;
const viewerOf = (userId: Oid) => ({
	id: userId.toHexString(),
	minor: false,
	steamId: "",
});

describe("the card on the arcade page", () => {
	test("says who leads today's route, and what the player flew", async () => {
		const [ann, bob, cat] = [await pilot(), await pilot(), await pilot()];
		await best(ann, TODAY, 900);
		await best(bob, TODAY, 400);
		await best(cat, SEASON, 5000);
		const closesAt = JANUARY.toISOString();
		expect(await sleighStatus(viewerOf(ann), NOW)).toMatchObject({
			best: { score: 900, you: true },
			closesAt,
			mine: 900,
		});
		expect(await sleighStatus(viewerOf(bob), NOW)).toMatchObject({
			best: { score: 900, you: false },
			mine: 400,
		});
		// A run on another route is none on today's.
		expect(await sleighStatus(viewerOf(cat), NOW)).toMatchObject({
			mine: null,
		});
		expect(await sleighStatus(null, NOW)).toMatchObject({
			best: { score: 900, you: false },
			mine: null,
		});
	});

	test("nobody has flown today", async () => {
		expect(await sleighStatus(null, NOW)).toEqual({
			best: null,
			closesAt: JANUARY.toISOString(),
			mine: null,
		});
	});
});

describe('the "!" for today\'s route', () => {
	const todo = (userId: Oid, now: Date) =>
		sleighTodo({ id: userId.toHexString() }, now);
	const WAITS = [{ id: "/arcade/sleigh", kind: "sleigh-route" as const }];

	test("waits for who flies this December until the route is flown", async () => {
		const [flies, never] = [await pilot(), await pilot()];
		await best(flies, SEASON, 900);
		expect(await todo(flies, NOW)).toEqual(WAITS);
		await best(flies, TODAY, 900);
		expect(await todo(flies, NOW)).toEqual([]);
		expect(await todo(flies, TOMORROW)).toEqual(WAITS);
		expect(await todo(never, NOW)).toEqual([]);
	});

	test("asks nothing once the season is over, nor of last year's pilots", async () => {
		const flew = await pilot();
		await best(flew, SEASON, 900);
		expect(await todo(flew, JANUARY)).toEqual([]);
		expect(await todo(flew, new Date("2027-12-01T00:00:00Z"))).toEqual([]);
	});
});

test('the game is "New" from opening day, every December', () => {
	const openedOn = (now: string) =>
		sleighOpening(new Date(now)).map(({ at, id }) => [id, at.toISOString()]);
	expect(openedOn("2026-12-25T10:00:00Z")).toEqual([
		["/arcade/sleigh", "2026-12-25T00:00:00.000Z"],
	]);
	expect(openedOn("2027-11-30T23:59:59Z")).toEqual([]);
	expect(openedOn("2027-12-01T00:00:00Z")).toEqual([
		["/arcade/sleigh", "2027-12-01T00:00:00.000Z"],
	]);
});
