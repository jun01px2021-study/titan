/// <reference types="bun" />

import { describe, expect, test } from "bun:test";

import { clampText, countOf, dayOf, formatCount, hexColor } from "./text";
import { withAlpha } from "./theme";

describe("formatCount and countOf", () => {
	test("group thousands and round", () => {
		expect(formatCount(1126)).toBe("1,126");
		expect(formatCount(12.6)).toBe("13");
	});

	test("pick the singular only for one", () => {
		expect(countOf(1, "owner")).toBe("1 owner");
		expect(countOf(0, "owner")).toBe("0 owners");
		expect(countOf(2, "reply", "replies")).toBe("2 replies");
		expect(countOf(4512, "hour")).toBe("4,512 hours");
	});
});

describe("dayOf", () => {
	test("names the weekday this year and the year in any other", () => {
		const now = new Date("2026-12-26T12:00:00Z");
		expect(dayOf(new Date("2026-12-21T20:00:00Z"), now)).toBe(
			"Monday 21 December"
		);
		expect(dayOf(new Date("2024-12-21T20:00:00Z"), now)).toBe(
			"21 December 2024"
		);
	});
});

describe("clampText", () => {
	test("leaves short text alone but flattens whitespace", () => {
		expect(clampText("  a\n b  ", 10)).toBe("a b");
	});

	test("cuts long text on a word with an ellipsis", () => {
		const out = clampText("the quick brown fox jumps over the lazy dog", 20);
		expect(out).toBe("the quick brown fox…");
		expect(out.length).toBeLessThanOrEqual(20);
	});

	test("cuts a long word mid-word", () => {
		expect(clampText("abcdefghijklmnopqrstuvwxyz", 10)).toBe("abcdefghi…");
	});

	test("never leaves half an emoji", () => {
		expect(clampText("abcdefgh😀😀😀", 10)).toBe("abcdefgh…");
	});
});

describe("hexColor and withAlpha", () => {
	test("read six-digit hex with or without #", () => {
		expect(hexColor("B09EBD")).toBe("#b09ebd");
		expect(hexColor("#4bdeff")).toBe("#4bdeff");
		expect(hexColor("red")).toBeNull();
		expect(hexColor(null)).toBeNull();
	});

	test("give satori's comma rgba for CSS rgb and hex", () => {
		expect(withAlpha("rgb(172 0 230)", 0.5)).toBe("rgba(172, 0, 230, 0.5)");
		expect(withAlpha("#4bdeff", 1)).toBe("rgba(75, 222, 255, 1)");
		expect(withAlpha("nonsense", 0.2)).toBe("rgba(75, 222, 255, 0.2)");
	});
});
