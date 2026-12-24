// The end of a fight: the server plays it again, and a line lands once.
import { beforeEach, describe, expect, test } from "bun:test";
import { ARCADE_PLAY_RULES } from "@hype/contracts/arcade-play";
import {
	FISHING_CATCHES,
	type FishingCatchId,
} from "@hype/contracts/fishing-catches";
import { REEL_TICK_MS } from "@hype/contracts/fishing-reel";
import { FISHING_RULES, reelOpenMs } from "@hype/contracts/fishing-rules";
import { FishingBestModel, TitleGrantModel } from "@hype/db";

import { type Oid, setupTestDb } from "../commerce/test-helpers";
import { at, DAY_MS, player, T0 } from "../farm/test-helpers";
import { fishingBoard } from "./leaderboard";
import { FISHING_TITLE, reelIn } from "./reel";
import { angler, emptyPond, lineOf, rowOf, steadyHand } from "./test-helpers";

setupTestDb("fishing-reel");
beforeEach(async () => {
	await emptyPond();
});

type Fields = Parameters<typeof lineOf>[1];

/** A hooked line, struck at `T0`, with the presses that land it. */
async function hooked(
	userId: Oid,
	fields: Fields = {},
	row: Record<string, unknown> = {}
) {
	const line = lineOf(T0, { struckAt: T0, ...fields });
	await angler(userId, { line, ...row });
	const { ticks, toggles } = steadyHand(line);
	return {
		done: at(ticks * REEL_TICK_MS),
		line,
		order: { line: String(line._id), toggles },
	};
}
const record = (catchId: FishingCatchId, best = 1) => ({
	best,
	catchId,
	count: 1,
	firstAt: T0,
});

describe("a fight that lands", () => {
	test("fills basket, book and board, and pays XP the first time", async () => {
		const p = await player();
		const { done, line, order } = await hooked(p.userId);
		const result = await reelIn(p.id, order, { now: done });
		expect(result).toMatchObject({
			best: true,
			bookFull: false,
			end: "landed",
			first: true,
			item: { catchId: "boot", grams: line.grams, id: order.line },
		});
		expect(result.play?.xp).toBe(ARCADE_PLAY_RULES.fishing.actions.first);
		expect(result.state.line).toBeNull();
		expect(result.state.basket).toHaveLength(1);
		expect(result.state.book).toMatchObject([
			{ best: line.grams, catchId: "boot", count: 1 },
		]);
		const board = await fishingBoard(p.id, done);
		expect(board.me).toMatchObject({ grams: line.grams, rank: 1 });
		const next = await fishingBoard(p.id, at(7 * DAY_MS));
		expect(next.rows).toEqual([]);
	});

	test("asked for several times at the same moment it lands once", async () => {
		const p = await player();
		const { done, order } = await hooked(p.userId);
		const results = await Promise.allSettled(
			[1, 2, 3, 4].map(() => reelIn(p.id, order, { now: done }))
		);
		expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
		expect((await rowOf(p.userId))?.basket).toHaveLength(1);
		await expect(reelIn(p.id, order, { now: done })).rejects.toMatchObject({
			code: "FISHING_NO_LINE",
		});
	});

	test("a lighter one of a known kind pays no XP and keeps the record", async () => {
		const p = await player();
		await FishingBestModel.create({
			catchId: "boot",
			grams: 1300,
			reachedAt: T0,
			userId: p.userId,
			week: "2026-11-30",
		});
		const { done, order } = await hooked(
			p.userId,
			{},
			{ book: [record("boot", 1300)] }
		);
		const result = await reelIn(p.id, order, { now: done });
		expect(result).toMatchObject({ best: false, first: false, play: null });
		expect(result.state.book).toMatchObject([{ best: 1300, count: 2 }]);
		expect((await fishingBoard(p.id, done)).me?.grams).toBe(1300);
	});

	test("the last one of the book brings the title", async () => {
		const p = await player();
		const last = FISHING_CATCHES[0].id;
		const { done, order } = await hooked(
			p.userId,
			{ catchId: last },
			{ book: FISHING_CATCHES.slice(1).map((c) => record(c.id)) }
		);
		const result = await reelIn(p.id, order, { now: done });
		expect(result).toMatchObject({ bookFull: true, first: true });
		expect(
			await TitleGrantModel.countDocuments({
				key: FISHING_TITLE.key,
				userId: p.userId,
			})
		).toBe(1);
	});
});

describe("a fight that does not", () => {
	test("no press at all lets it slip off, and the line is out", async () => {
		const p = await player();
		const { done, line } = await hooked(p.userId);
		const result = await reelIn(
			p.id,
			{ line: String(line._id), toggles: [] },
			{ now: done }
		);
		expect(result).toMatchObject({ end: "slipped", item: null, play: null });
		expect(result.state).toMatchObject({ basket: [], book: [], line: null });
	});

	test("faster than the clock, or than a hand, is refused", async () => {
		const p = await player();
		const { done, order } = await hooked(p.userId);
		const early = new Date(done.getTime() - FISHING_RULES.reelGraceMs - 1);
		await expect(reelIn(p.id, order, { now: early })).rejects.toMatchObject({
			code: "FISHING_REEL_REFUSED",
		});
		const machine = Array.from({ length: 60 }, (_, i) => i + 1);
		await expect(
			reelIn(p.id, { ...order, toggles: machine }, { now: done })
		).rejects.toMatchObject({ code: "FISHING_REEL_REFUSED" });
		expect((await rowOf(p.userId))?.basket).toHaveLength(0);
	});

	test("a line that never hooked, or long ago, lands nothing", async () => {
		const p = await player();
		const { order } = await hooked(p.userId);
		await expect(
			reelIn(p.id, order, { now: at(reelOpenMs(false) + 1) })
		).rejects.toMatchObject({ code: "FISHING_NO_LINE" });
		const other = await player();
		const line = lineOf(at(1000));
		await angler(other.userId, { line });
		await expect(
			reelIn(
				other.id,
				{ line: String(line._id), toggles: order.toggles },
				{ now: at(2000) }
			)
		).rejects.toMatchObject({ code: "FISHING_NO_LINE" });
	});
});
