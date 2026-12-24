// One line per player, the server's clock and dice: nothing about the bite
// leaves before its time, and a strike counts once.
import { beforeEach, describe, expect, test } from "bun:test";
import { catchesAt, fishingCatch } from "@hype/contracts/fishing-catches";
import { FISHING_RULES, reelOpenMs } from "@hype/contracts/fishing-rules";

import { setupTestDb } from "../commerce/test-helpers";
import { at, LUCKY, player, T0, UNLUCKY } from "../farm/test-helpers";
import { awaitBite, castLine, rollLine, strikeLine } from "./line";
import { getPond } from "./store";
import { angler, basketItem, emptyPond, lineOf, rowOf } from "./test-helpers";

setupTestDb("fishing-line");
beforeEach(async () => {
	await emptyPond();
});

const CAST = { calm: false, cut: false };
const SECRETS = ["biteAt", "catchId", "grams", "pull", "seed"];
const { biteMaxMs, biteMinMs, strikeMs } = FISHING_RULES;

describe("the dice", () => {
	test("the bite comes within its time, with a weight in the range", () => {
		for (const rng of [LUCKY, UNLUCKY]) {
			const line = rollLine(T0, false, rng);
			const wait = line.biteAt.getTime() - T0.getTime();
			expect(wait).toBeGreaterThanOrEqual(biteMinMs);
			expect(wait).toBeLessThanOrEqual(biteMaxMs);
			const [low, high] = fishingCatch(line.catchId).grams;
			expect(line.grams).toBeGreaterThanOrEqual(low);
			expect(line.grams).toBeLessThanOrEqual(high);
			expect(catchesAt(T0.getUTCHours()).map((c) => c.id)).toContain(
				line.catchId
			);
		}
	});
});

describe("casting", () => {
	test("answers with the line and nothing about the bite", async () => {
		const p = await player();
		const cast = await castLine(p.id, CAST, { now: T0 });
		expect(Object.keys(cast).sort()).toEqual(["calm", "line"]);
		const pond = await getPond(p.id, { now: T0 });
		expect(pond.line).toEqual({ calm: false, id: cast.line, stage: "waiting" });
		for (const secret of SECRETS) {
			expect(JSON.stringify(pond)).not.toContain(`"${secret}"`);
		}
	});

	test("one line per player, however many tabs cast", async () => {
		const p = await player();
		const casts = await Promise.allSettled(
			[1, 2, 3, 4].map(() => castLine(p.id, CAST, { now: T0 }))
		);
		expect(casts.filter((c) => c.status === "fulfilled")).toHaveLength(1);
		await expect(castLine(p.id, CAST, { now: at(1000) })).rejects.toMatchObject(
			{ code: "FISHING_LINE_OUT" }
		);
	});

	test("cutting it, or waiting till it is over, makes room", async () => {
		const p = await player();
		const first = await castLine(p.id, CAST, { now: T0 });
		const cut = await castLine(p.id, { ...CAST, cut: true }, { now: at(500) });
		expect(cut.line).not.toBe(first.line);
		await expect(
			strikeLine(p.id, first.line, { now: at(biteMaxMs) })
		).rejects.toMatchObject({ code: "FISHING_NO_LINE" });
		const later = await castLine(p.id, CAST, { now: at(60_000) });
		expect(later.line).not.toBe(cut.line);
	});

	test("a full basket keeps the line dry", async () => {
		const p = await player();
		await angler(p.userId, {
			basket: Array.from({ length: FISHING_RULES.basket }, () =>
				basketItem("boot")
			),
		});
		await expect(castLine(p.id, CAST, { now: T0 })).rejects.toMatchObject({
			code: "FISHING_BASKET_FULL",
		});
	});
});

describe("the bite", () => {
	test("is told when it happens, not before", async () => {
		const p = await player();
		const line = lineOf(new Date(Date.now() + 700));
		await angler(p.userId, { line });
		expect(await awaitBite(p.id, String(line._id))).toEqual({ bite: true });
		expect(Date.now()).toBeGreaterThanOrEqual(line.biteAt.getTime());
	});

	test("a page that goes away ends the wait with nothing", async () => {
		const p = await player();
		const line = lineOf(new Date(Date.now() + 30_000));
		await angler(p.userId, { line });
		const gone = AbortSignal.timeout(100);
		expect(await awaitBite(p.id, String(line._id), gone)).toEqual({
			bite: false,
		});
	});

	test("nobody can ask about a line that is not theirs", async () => {
		const [p, other] = await Promise.all([player(), player()]);
		const line = lineOf(new Date(Date.now() + 30_000));
		await angler(p.userId, { line });
		await expect(awaitBite(other.id, String(line._id))).rejects.toMatchObject({
			code: "FISHING_NO_LINE",
		});
	});
});

describe("the strike", () => {
	const struck = async (now: Date) => {
		const p = await player();
		const line = lineOf(T0);
		await angler(p.userId, { line });
		const id = String(line._id);
		return { id, line, p, result: await strikeLine(p.id, id, { now }) };
	};

	test("too early and too late pull an empty hook out", async () => {
		for (const [now, result] of [
			[at(-1), "early"],
			[at(FISHING_RULES.strikeMinMs - 1), "early"],
			[at(strikeMs + 1), "late"],
		] as const) {
			// biome-ignore lint/performance/noAwaitInLoops: one strike at a time
			const strike = await struck(now);
			expect(strike.result).toEqual({ reel: null, result });
			expect((await rowOf(strike.p.userId))?.line).toBeNull();
			await expect(
				strikeLine(strike.p.id, strike.id, { now: at(500) })
			).rejects.toMatchObject({ code: "FISHING_NO_LINE" });
		}
	});

	test("in time it hooks, once, and tells only how it fights", async () => {
		const { id, line, p, result } = await struck(at(600));
		expect(result).toEqual({
			reel: { calm: false, pull: line.pull, seed: line.seed },
			result: "hooked",
		});
		await expect(strikeLine(p.id, id, { now: at(700) })).rejects.toMatchObject({
			code: "FISHING_NO_LINE",
		});
		expect((await getPond(p.id, { now: at(700) })).line?.stage).toBe("hooked");
		const over = at(600 + reelOpenMs(false) + 1);
		expect((await getPond(p.id, { now: over })).line).toBeNull();
	});

	test("two tabs that strike at the same moment hook it once", async () => {
		const p = await player();
		const line = lineOf(T0);
		await angler(p.userId, { line });
		const strikes = await Promise.allSettled(
			[1, 2, 3].map(() => strikeLine(p.id, String(line._id), { now: at(600) }))
		);
		expect(strikes.filter((s) => s.status === "fulfilled")).toHaveLength(1);
	});
});
