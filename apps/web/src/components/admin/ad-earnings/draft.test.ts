/// <reference types="bun" />
import { describe, expect, test } from "bun:test";
import type { AdFigure } from "@hype/contracts/ad-earnings";

import {
	figureDraftOf,
	figureErrors,
	figureInputOf,
	parseCount,
	parseMoney,
	withSource,
} from "./draft";

const NOW = new Date("2026-12-24T12:00:00Z");

const FIGURE: AdFigure = {
	cents: 1205,
	currency: "EUR",
	day: "2026-12-20",
	id: "a".repeat(24),
	opened: null,
	payer: "Example network",
	place: "launcher",
	shown: 0,
	source: "slot",
};

const problems = (draft: Parameters<typeof figureErrors>[0]) =>
	Object.entries(figureErrors(draft, NOW))
		.filter(([, message]) => message)
		.map(([field]) => field);

test("parseMoney reads cents without rounding", () => {
	expect(parseMoney("12.34")).toBe(1234);
	expect(parseMoney("0,5")).toBe(50);
	expect(parseMoney("1.15")).toBe(115);
	expect(parseMoney("0")).toBe(0);
	expect(parseMoney("  ")).toBeNull();
	for (const bad of ["1,234", "12.345", "-1", "$5", "abc", "999999999"]) {
		expect(parseMoney(bad)).toBeUndefined();
	}
});

test("parseCount reads whole numbers", () => {
	expect(parseCount("1234")).toBe(1234);
	expect(parseCount("1,234,567")).toBe(1_234_567);
	expect(parseCount("0")).toBe(0);
	expect(parseCount("")).toBeNull();
	for (const bad of ["1.5", "12,34", "-3", "many", "999999999999"]) {
		expect(parseCount(bad)).toBeUndefined();
	}
});

describe("the form", () => {
	test("starts on yesterday's UTC day with every number unknown", () => {
		const draft = figureDraftOf(undefined, NOW);
		expect(draft.day).toBe("2026-12-23");
		expect([draft.money, draft.opened, draft.shown]).toEqual(["", "", ""]);
		expect(problems(draft)).toEqual(["money", "payer"]);
		expect(figureInputOf(draft)).toBeNull();
	});

	test("a figure goes through the form unchanged", () => {
		const { id: _, ...values } = FIGURE;
		const draft = figureDraftOf(FIGURE, NOW);
		expect(draft.money).toBe("12.05");
		expect(draft.shown).toBe("0");
		expect(problems(draft)).toEqual([]);
		expect(figureInputOf(draft)).toEqual({ ...values, currency: "EUR" });
	});

	test("an ad slot may know only how often it was shown", () => {
		const draft = { ...figureDraftOf(FIGURE, NOW), money: "", shown: "40" };
		expect(problems(draft)).toEqual([]);
		expect(figureInputOf(draft)?.cents).toBeNull();
	});

	test("a sponsor line needs the money and sends no counts", () => {
		const draft = withSource(
			{ ...figureDraftOf(FIGURE, NOW), money: "", shown: "40" },
			"line"
		);
		expect(draft.place).toBe("game");
		expect(problems(draft)).toEqual(["money"]);
		expect(figureInputOf({ ...draft, money: "5" })).toMatchObject({
			cents: 500,
			opened: null,
			shown: null,
		});
	});

	test("refuses a day that has not come and a missing day", () => {
		const draft = figureDraftOf(FIGURE, NOW);
		expect(problems({ ...draft, day: "2026-12-25" })).toEqual(["day"]);
		expect(problems({ ...draft, day: "" })).toEqual(["day"]);
	});
});

test("another source keeps a server that fits", () => {
	const server = "b".repeat(24);
	const draft = { ...figureDraftOf(undefined, NOW), place: server };
	expect(withSource(draft, "line").place).toBe(server);
	expect(withSource(draft, "message").place).toBe("web");
});
