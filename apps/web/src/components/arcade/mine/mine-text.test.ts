import { describe, expect, test } from "bun:test";
import type { MineState } from "@hype/contracts/mine";
import {
	emptyLevels,
	MINE_GRAINS_MAX,
	MINE_RULES,
	mineBarPrice,
	minePrice,
} from "@hype/contracts/mine-rules";

import {
	buyPlan,
	helperGrains,
	levelsIn,
	mineNow,
	oreText,
	rockProgress,
	smeltPlan,
	spanText,
} from "./mine-text";

const state = (over: Partial<MineState> = {}): MineState => ({
	away: { grains: 0, seconds: 0, stopped: false },
	bars: 0,
	dug: 0,
	grains: 0,
	levels: emptyLevels(),
	now: "2026-12-25T12:00:00.000Z",
	secondsLeft: 8 * 3600,
	vein: 0,
	week: {
		capCents: 20_000,
		paidCents: 0,
		resetsAt: "2026-12-28T00:00:00.000Z",
	},
	...over,
});

describe("ore on the page", () => {
	test("shows the tenth only while it is small", () => {
		expect(oreText(0)).toBe("0");
		expect(oreText(11)).toBe("1.1");
		expect(oreText(860)).toBe("86");
		expect(oreText(123_456)).toBe("12.3K");
	});

	test("counts whole seconds and hits since the last answer", () => {
		const levels = { ...emptyLevels(), miniSentry: 2 };
		const now = mineNow(state({ grains: 50, levels }), 3999, 4);
		// 3 seconds of 2 ore, and 4 hits of 1 ore.
		expect(now.grains).toBe(50 + 60 + 40);
		expect(now.stopped).toBe(false);
	});

	test("stops after eight hours, and never goes past the store", () => {
		const levels = { ...emptyLevels(), payload: 50 };
		const day = 24 * 3_600_000;
		const now = mineNow(state({ levels, secondsLeft: 10 }), day, 0);
		expect(now.grains).toBe(now.perSecond * 10);
		expect(now.stopped).toBe(true);
		expect(
			mineNow(state({ grains: MINE_GRAINS_MAX, levels }), day, 9).grains
		).toBe(MINE_GRAINS_MAX);
	});
});

describe("buying", () => {
	test("one, ten or as many as the ore is enough for", () => {
		const grains = minePrice("miniSentry", 0, 3);
		expect(buyPlan("miniSentry", 0, grains, "1")).toMatchObject({
			count: 1,
			ready: true,
		});
		expect(buyPlan("miniSentry", 0, grains, "10")).toMatchObject({
			count: 10,
			ready: false,
		});
		expect(buyPlan("miniSentry", 0, grains, "max")).toEqual({
			count: 3,
			full: false,
			price: grains,
			ready: true,
		});
	});

	test("shows the price of one level while the ore is too little", () => {
		expect(buyPlan("payload", 0, 0, "max")).toMatchObject({
			count: 1,
			price: minePrice("payload", 0),
			ready: false,
		});
	});

	test("never goes past the top level", () => {
		expect(buyPlan("pickaxe", 45, MINE_GRAINS_MAX, "10").count).toBe(5);
		expect(buyPlan("pickaxe", 50, MINE_GRAINS_MAX, "max")).toMatchObject({
			full: true,
			ready: false,
		});
	});

	test("a helper's own share, and all levels", () => {
		expect(helperGrains("dispenser", 2, 0)).toBe(160);
		expect(helperGrains("dispenser", 2, 10)).toBe(320);
		expect(levelsIn({ ...emptyLevels(), payload: 3, pickaxe: 4 })).toBe(7);
	});
});

describe("the furnace", () => {
	test("as many bars as the ore is enough for", () => {
		expect(smeltPlan(state(), mineBarPrice(0, 4))).toMatchObject({
			pays: 4 * MINE_RULES.barCents,
			price: mineBarPrice(0, 4),
			ready: 4,
			weekFull: false,
		});
	});

	test("the last bar of a week pays what is left", () => {
		const week = { ...state().week, paidCents: 20_000 - 30 };
		expect(smeltPlan(state({ week }), mineBarPrice(0, 9))).toMatchObject({
			pays: 30,
			ready: 2,
		});
	});

	test("a full week and a full day", () => {
		const week = { ...state().week, paidCents: 20_000 };
		expect(smeltPlan(state({ week }), MINE_GRAINS_MAX)).toMatchObject({
			ready: 0,
			weekFull: true,
		});
		const bars = MINE_RULES.barsPerDay;
		expect(smeltPlan(state({ bars }), MINE_GRAINS_MAX)).toMatchObject({
			dayFull: true,
			ready: 0,
		});
	});
});

describe("words", () => {
	test("the rock opens step by step", () => {
		expect(rockProgress(0)).toEqual({ next: 1000, share: 0, stage: 0 });
		expect(rockProgress(500).share).toBe(0.5);
		expect(rockProgress(MINE_GRAINS_MAX)).toEqual({
			next: null,
			share: 1,
			stage: 5,
		});
	});

	test("time", () => {
		expect(spanText(8 * 3600)).toBe("8 h 0 min");
		expect(spanText(30)).toBe("1 min");
	});
});
