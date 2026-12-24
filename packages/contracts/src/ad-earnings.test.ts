import { describe, expect, test } from "bun:test";

import {
	type AdFigureInput,
	adFigureInputSchema,
	adPlaceFits,
	isAdDay,
} from "./ad-earnings";

const SERVER = "a".repeat(24);
const figure: AdFigureInput = {
	cents: 123,
	currency: "USD",
	day: "2026-12-24",
	opened: 4,
	payer: "Example network",
	place: "web",
	shown: 500,
	source: "slot",
};
const accepts = (patch: Partial<AdFigureInput>) =>
	adFigureInputSchema.safeParse({ ...figure, ...patch }).success;

describe("a figure staff type in", () => {
	test("needs a real day", () => {
		expect(isAdDay("2026-12-24")).toBe(true);
		expect(isAdDay("2026-02-31")).toBe(false);
		expect(isAdDay("2026-13-01")).toBe(false);
		expect(isAdDay("24-12-2026")).toBe(false);
		expect(accepts({ day: "2026-02-31" })).toBe(false);
	});

	test("may leave a number unknown, but not all of them", () => {
		expect(accepts({})).toBe(true);
		expect(accepts({ cents: null })).toBe(true);
		expect(accepts({ cents: 0, opened: null, shown: null })).toBe(true);
		expect(accepts({ cents: null, opened: null, shown: null })).toBe(false);
		expect(accepts({ cents: 1.5 })).toBe(false);
		expect(accepts({ payer: " " })).toBe(false);
	});

	test("holds only the money of a line we count ourselves", () => {
		const line = { place: SERVER, source: "line" } as const;
		expect(accepts({ ...line, opened: null, shown: null })).toBe(true);
		expect(accepts({ ...line, opened: null })).toBe(false);
		expect(accepts({ ...line, cents: null, opened: null, shown: null })).toBe(
			false
		);
	});

	test("names a place where the source runs", () => {
		expect(adPlaceFits("slot", SERVER)).toBe(true);
		expect(adPlaceFits("slot", "launcher")).toBe(true);
		expect(adPlaceFits("slot", "elsewhere")).toBe(false);
		expect(adPlaceFits("line", "game")).toBe(true);
		expect(adPlaceFits("line", "web")).toBe(false);
		expect(adPlaceFits("message", "web")).toBe(true);
		expect(adPlaceFits("message", SERVER)).toBe(false);
	});
});
