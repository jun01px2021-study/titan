/// <reference types="bun" />

import { describe, expect, test } from "bun:test";

import { coinGap, runSlice, sameFrames } from "./coin-share";

const coin = (kind: string, px: number, pose: unknown = null) => ({
	kind,
	pose,
	px,
});

describe("coinGap: how often the coins are drawn", () => {
	test("30 times a second, never faster", () => {
		expect(coinGap(0)).toBeCloseTo(1000 / 30);
		expect(coinGap(3)).toBeCloseTo(1000 / 30);
	});

	test("a slow device draws less often, but never stands still", () => {
		expect(coinGap(10)).toBe(100);
		expect(coinGap(500)).toBe(200);
	});
});

describe("sameFrames: one drawing for all coins that look the same", () => {
	test("the same kind and size share one, others do not", () => {
		const a = coin("scrap", 48);
		const b = coin("scrap", 48);
		const big = coin("scrap", 96);
		const ticket = coin("ticket", 48);
		expect(sameFrames([a, big, b, ticket])).toEqual([[a, b], [big], [ticket]]);
	});

	test("a coin with its own pose is drawn alone", () => {
		const a = coin("scrap", 48);
		const posed = coin("scrap", 48, () => 0);
		const b = coin("scrap", 48);
		expect(sameFrames([a, posed, b])).toEqual([[a, b], [posed]]);
	});
});

describe("runSlice: work cut up for idle time", () => {
	function* three() {
		yield;
		yield;
	}

	test("stops when the time is up and goes on from there", () => {
		const steps = three();
		expect(runSlice(steps, 5, () => 9)).toBe(false);
		expect(runSlice(steps, 5, () => 9)).toBe(false);
		expect(runSlice(steps, 5, () => 9)).toBe(true);
	});

	test("does all of it when there is time", () => {
		expect(runSlice(three(), 5, () => 0)).toBe(true);
	});
});
