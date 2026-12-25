/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import type { TradebotConfig } from "@/components/tradebot/types";

import { afterGain, needAmount, wayFor } from "./need";
import {
	type Asset,
	findPair,
	type NeedCurrency,
	offeredPairs,
	type Pair,
	pairKey,
	type SwapNeed,
} from "./pairs";
import { type SwapFacts, swapQuote } from "./quote";

const config: TradebotConfig = {
	botOffersOff: "off",
	botOnline: true,
	botSendsOffers: false,
	botSteamId: "76561198000000001",
	enabled: true,
	exchange: {
		creditPackages: [
			{ creditsCents: 81_000, refined: 3 },
			{ creditsCents: 648_000, refined: 24 },
			{ creditsCents: 818_000, refined: 30 },
		],
		gemsPerKey: 38_025,
		gemsPerRefined: 900,
		maxKeys: 26,
		maxRefined: 200,
	},
	keysPerMonth: 1,
	keysPerYear: 10,
	maxMonths: 12,
	mode: "bot",
	orderTtlMinutes: 30,
	ordersPaused: false,
	plans: [{ keys: 1, months: 1 }],
	tradeUrl: "https://steamcommunity.com/tradeoffer/new/?partner=1&token=x",
};

const facts = (over: Partial<SwapFacts> = {}): SwapFacts => ({
	cards: true,
	gemCreditCents: 30,
	gems: 12_500,
	lifetime: false,
	stock: {
		key: { priceCents: 250, quantity: 8 },
		refined: { priceCents: 5, quantity: 40 },
	},
	trade: { bot: true, config, open: true, rates: config.exchange },
	...over,
});

const pair = (pay: Asset, get: Asset): Pair => {
	const found = findPair(pay, get);
	if (!found) {
		throw new Error(`${pay} to ${get} is not a pair`);
	}
	return found;
};
const convert = pair("gems", "credits");
const metal = pair("refined", "gems");
const packs = pair("refined", "credits");
const keys = pair("keys", "gems");
const need = (amount: number, currency: NeedCurrency): SwapNeed => ({
	amount,
	back: "/cart",
	currency,
});
const all = offeredPairs({ cards: true, keysForGems: true, trades: true });

describe("the amount filled in", () => {
	test("is rounded up, so at least the need comes back", () => {
		for (const cents of [1, 29, 30, 31, 1550, 99_999]) {
			const raw = needAmount(convert, need(cents, "credits"), facts());
			const { get, pay } = swapQuote(convert, raw ?? "", facts());
			expect(get).toBeGreaterThanOrEqual(cents);
			// Not one gem more than it takes.
			expect((pay - 1) * 30).toBeLessThan(cents);
		}
		expect(needAmount(metal, need(901, "gems"), facts())).toBe("2");
		expect(needAmount(keys, need(38_025, "gems"), facts())).toBe("1");
	});

	test("credits for metal are the smallest pack that is enough", () => {
		expect(needAmount(packs, need(500, "credits"), facts())).toBe("3");
		expect(needAmount(packs, need(81_001, "credits"), facts())).toBe("24");
		expect(needAmount(packs, need(9_000_000, "credits"), facts())).toBe("30");
	});

	test("never asks for more than one order takes", () => {
		expect(needAmount(metal, need(900 * 500, "gems"), facts())).toBe("200");
		expect(needAmount(convert, need(90_000_000, "credits"), facts())).toBe(
			"1000000"
		);
	});

	test("nothing for another currency, or without a rate", () => {
		expect(needAmount(convert, need(5, "gems"), facts())).toBeNull();
		expect(
			needAmount(metal, need(5, "gems"), facts({ trade: null }))
		).toBeNull();
	});
});

describe("another way", () => {
	const way = (from: Pair, what: SwapNeed, over?: Partial<SwapFacts>) => {
		const found = wayFor(from, what, all, facts(over));
		return found ? pairKey(found) : null;
	};

	test("only when this one is not enough", () => {
		expect(way(convert, need(3000, "credits"))).toBeNull();
		expect(way(convert, need(3000, "credits"), { gems: 99 })).toBe(
			"refined-credits"
		);
		// More metal than one order takes: keys do it.
		expect(way(metal, need(200_000, "gems"))).toBe("keys-gems");
	});

	test("nothing when no exchange covers it", () => {
		expect(
			way(convert, need(3000, "credits"), { gems: 0, trade: null })
		).toBeNull();
	});
});

describe("after an exchange", () => {
	test("the rest is still needed, until it is enough", () => {
		expect(afterGain(need(100, "credits"), "credits", 60)?.amount).toBe(40);
		expect(afterGain(need(100, "credits"), "credits", 120)).toBeNull();
		expect(afterGain(need(100, "gems"), "credits", 500)?.amount).toBe(100);
	});
});
