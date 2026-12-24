import { describe, expect, test } from "bun:test";
import type { AdFigure } from "@hype/contracts/ad-earnings";

import { addMoney, earningsRows } from "./earnings-rows";

const DAY = "2026-12-24";
const SERVER = "0123456789abcdef01234567";

const figure = (patch: Partial<AdFigure> = {}): AdFigure => ({
	cents: 1250,
	currency: "USD",
	day: DAY,
	id: "f1",
	opened: 4,
	payer: "Example network",
	place: "web",
	shown: 900,
	source: "slot",
	...patch,
});

describe("addMoney", () => {
	test("adds the same currency and keeps others apart", () => {
		const usd = addMoney(null, { cents: 100, currency: "USD" });
		const more = addMoney(usd, { cents: 50, currency: "USD" });
		expect(addMoney(more, { cents: 7, currency: "EUR" })).toEqual([
			{ cents: 7, currency: "EUR" },
			{ cents: 150, currency: "USD" },
		]);
	});
});

describe("earningsRows", () => {
	test("nothing recorded gives no row", () => {
		expect(earningsRows([], [], [])).toEqual([]);
	});

	test("a counted line has unknown money, and no opened number in game", () => {
		const count = { day: DAY, opened: 0, shown: 12 };
		expect(
			earningsRows(
				[
					{ ...count, place: SERVER, source: "line" },
					{ ...count, opened: 3, place: "web", source: "message" },
				],
				[],
				[]
			)
		).toEqual([
			{
				day: DAY,
				earned: null,
				opened: null,
				payer: null,
				place: SERVER,
				shown: 12,
				source: "line",
			},
			{
				day: DAY,
				earned: null,
				opened: 3,
				payer: null,
				place: "web",
				shown: 12,
				source: "message",
			},
		]);
	});

	test("money typed in for a line joins its counts", () => {
		const paid = { opened: null, shown: null, source: "message" } as const;
		const rows = earningsRows(
			[{ day: DAY, opened: 1, place: "web", shown: 5, source: "message" }],
			[
				figure({ ...paid, payer: "One" }),
				figure({ ...paid, cents: 750, payer: "Two" }),
			],
			[]
		);
		expect(rows).toHaveLength(1);
		expect(rows[0]).toMatchObject({
			earned: [{ cents: 2000, currency: "USD" }],
			opened: 1,
			payer: null,
			shown: 5,
		});
	});

	test("each network of an ad slot keeps its own row", () => {
		const rows = earningsRows(
			[],
			[
				figure({ payer: "B network" }),
				figure({ cents: null, opened: null, payer: "A network" }),
			],
			[]
		);
		expect(rows.map((r) => [r.payer, r.earned, r.opened, r.shown])).toEqual([
			["A network", null, null, 900],
			["B network", [{ cents: 1250, currency: "USD" }], 4, 900],
		]);
	});

	test("a report of nothing earned is 0, not unknown", () => {
		expect(earningsRows([], [figure({ cents: 0 })], [])[0]?.earned).toEqual([
			{ cents: 0, currency: "USD" },
		]);
	});

	test("invoices of a server and day add up, newest day first", () => {
		const rows = earningsRows(
			[],
			[],
			[
				{ cents: 500, day: "2026-12-23", place: SERVER },
				{ cents: 1000, day: DAY, place: SERVER },
				{ cents: 200, day: DAY, place: SERVER },
			]
		);
		expect(rows.map((r) => [r.day, r.earned, r.shown])).toEqual([
			[DAY, [{ cents: 1200, currency: "USD" }], null],
			["2026-12-23", [{ cents: 500, currency: "USD" }], null],
		]);
	});
});
