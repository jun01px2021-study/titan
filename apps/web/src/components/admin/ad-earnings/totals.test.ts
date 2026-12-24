/// <reference types="bun" />
import { describe, expect, test } from "bun:test";
import type { AdEarningsRow } from "@hype/contracts/ad-earnings";

import { earningsLines, filterRows, missingText, totalsOf } from "./totals";

const row = (patch: Partial<AdEarningsRow>): AdEarningsRow => ({
	day: "2026-12-24",
	earned: null,
	opened: null,
	payer: null,
	place: "web",
	shown: null,
	source: "slot",
	...patch,
});

describe("totalsOf", () => {
	test("no rows have no total, not a total of 0", () => {
		expect(totalsOf([])).toEqual({
			earned: { missing: 0, value: null },
			opened: { missing: 0, value: null },
			shown: { missing: 0, value: null },
		});
	});

	test("sums what is known and says on how many days it is missing", () => {
		const totals = totalsOf([
			row({ earned: [{ cents: 150, currency: "USD" }], shown: 10 }),
			row({ day: "2026-12-23", shown: 5 }),
			// The same day twice is one missing day.
			row({ day: "2026-12-23", payer: "Example", shown: 0 }),
		]);
		expect(totals.earned).toEqual({
			missing: 1,
			value: [{ cents: 150, currency: "USD" }],
		});
		expect(totals.shown).toEqual({ missing: 0, value: 15 });
		expect(totals.opened).toEqual({ missing: 2, value: null });
	});

	test("keeps currencies apart and a reported 0 as 0", () => {
		const { earned } = totalsOf([
			row({ earned: [{ cents: 200, currency: "USD" }] }),
			row({ earned: [{ cents: 0, currency: "EUR" }] }),
			row({ earned: [{ cents: 50, currency: "USD" }] }),
		]);
		expect(earned.value).toEqual([
			{ cents: 0, currency: "EUR" },
			{ cents: 250, currency: "USD" },
		]);
	});
});

const ROWS = [
	row({ place: "game", shown: 3, source: "line" }),
	row({ payer: "Example", shown: 7 }),
	row({ day: "2026-12-23", payer: "Example", shown: 1 }),
	row({ day: "2026-12-23", payer: "Other", shown: 2 }),
];

describe("earningsLines", () => {
	test("a line per day keeps the order", () => {
		const lines = earningsLines(ROWS, false);
		expect(lines.map((line) => [line.day, line.shown.value])).toEqual([
			["2026-12-24", 3],
			["2026-12-24", 7],
			["2026-12-23", 1],
			["2026-12-23", 2],
		]);
		expect(new Set(lines.map((line) => line.key)).size).toBe(4);
	});

	test("the whole period is one line per source, place and network", () => {
		const lines = earningsLines(ROWS, true);
		expect(
			lines.map((line) => [line.day, line.source, line.payer, line.shown.value])
		).toEqual([
			[null, "slot", "Example", 8],
			[null, "slot", "Other", 2],
			[null, "line", null, 3],
		]);
	});
});

test("filterRows keeps one source and place", () => {
	expect(filterRows(ROWS, { place: "all", source: "all" })).toHaveLength(4);
	expect(filterRows(ROWS, { place: "all", source: "slot" })).toHaveLength(3);
	expect(filterRows(ROWS, { place: "game", source: "slot" })).toHaveLength(0);
});

test("missingText says why a number is not there", () => {
	expect(missingText("line", "opened")).toBe("Cannot be counted");
	expect(missingText("server", "shown")).toBe("Does not apply");
	expect(missingText("slot", "shown")).toBe("Not known");
	expect(missingText("message", "earned")).toBe("Not known");
});
