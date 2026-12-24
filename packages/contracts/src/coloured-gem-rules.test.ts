import { describe, expect, test } from "bun:test";

import {
	COLOURED_GEM_CURRENCIES,
	COLOURED_GEM_SOURCES,
	COLOURED_GEMS,
	type ColouredGemSource,
	colouredGemDay,
	colouredGemOffer,
	colouredGemReason,
	colouredGemReset,
	colouredGemSourceOf,
	colouredGemSources,
	GEM_COLOURS,
} from "./coloured-gem-rules";
import {
	findFlairItem,
	flairPriceCents,
	flairTradeable,
	isEarnedFlairSource,
} from "./flair-catalog";
import { LEDGER_CURRENCIES, ledgerRule, WALLET_CURRENCIES } from "./ledger";

const ITEMS = GEM_COLOURS.flatMap((colour) =>
	COLOURED_GEMS[colour].items.map((item) => ({ ...item, colour }))
);

describe("coloured gems", () => {
	test("each colour has its own currency, kept out of the normal wallet", () => {
		const own = GEM_COLOURS.map((colour) => COLOURED_GEMS[colour].currency);
		expect([...own].sort()).toEqual([...COLOURED_GEM_CURRENCIES].sort());
		for (const currency of COLOURED_GEM_CURRENCIES) {
			// WALLET_CURRENCIES is what shops, gifts, trades and staff can move.
			expect(WALLET_CURRENCIES as readonly string[]).not.toContain(currency);
			expect(LEDGER_CURRENCIES).toContain(currency);
		}
	});

	test("each buys earned looks only: not sold, not tradable, in one list", () => {
		expect(new Set(ITEMS.map(({ id }) => id)).size).toBe(ITEMS.length);
		for (const { colour, id, price } of ITEMS) {
			const item = findFlairItem(id);
			expect(item, id).toBeDefined();
			if (item) {
				expect(isEarnedFlairSource(item.source), id).toBe(true);
				expect(flairTradeable(item), id).toBe(false);
				expect(flairPriceCents(item), id).toBeNull();
			}
			expect(colouredGemOffer(id)).toEqual({ colour, price });
		}
		expect(colouredGemOffer("hat-party")).toBeNull();
	});

	test("every source has a line in the history and fits in one day", () => {
		for (const source of Object.keys(
			COLOURED_GEM_SOURCES
		) as ColouredGemSource[]) {
			const { amount, colour, ledger, reasons } = COLOURED_GEM_SOURCES[source];
			expect(ledgerRule(colouredGemReason(source))).toMatchObject({
				known: true,
				text: ledger,
			});
			expect(amount).toBeLessThanOrEqual(COLOURED_GEMS[colour].dailyLimit);
			for (const reason of reasons) {
				expect(colouredGemSourceOf(reason)).toBe(source);
			}
		}
		for (const colour of GEM_COLOURS) {
			expect(colouredGemSources(colour).length).toBeGreaterThan(0);
		}
		// A contract can be a player's own, so the kernel does not pay for it.
		expect(colouredGemSourceOf("contracts.turnIn")).toBeNull();
	});

	test("the day starts again at midnight UTC", () => {
		const last = new Date("2026-12-31T23:59:59.999Z");
		const first = new Date("2027-01-01T00:00:00.000Z");
		expect(colouredGemDay(last)).toBe("2026-12-31");
		expect(colouredGemDay(first)).toBe("2027-01-01");
		expect(colouredGemReset(last)).toEqual(first);
		expect(colouredGemReset(first)).toEqual(
			new Date("2027-01-02T00:00:00.000Z")
		);
	});
});
