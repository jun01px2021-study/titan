/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import {
	assetsOf,
	findPair,
	flipPair,
	isItemsForGems,
	isOffered,
	needFromAddress,
	needHref,
	type Offer,
	offeredPairs,
	type Pair,
	pairFromAddress,
	pairKey,
	pickAsset,
	pickNote,
	swapHref,
} from "./pairs";

const ALL: Offer = { cards: true, keysForGems: true, trades: true };
const all = offeredPairs(ALL);
const pair = (pay: Parameters<typeof findPair>[0], get: typeof pay): Pair => {
	const found = findPair(pay, get);
	if (!found) {
		throw new Error(`${pay} to ${get} is not a pair`);
	}
	return found;
};

describe("what is offered", () => {
	test("everything the Bank had, and nothing new", () => {
		expect(all.map(pairKey)).toEqual([
			"gems-credits",
			"refined-gems",
			"refined-credits",
			"keys-plus",
			"keys-gems",
			"card-keys",
			"card-refined",
		]);
	});

	test("gems always convert; the rest follows the site", () => {
		const none = { cards: false, keysForGems: false, trades: false };
		expect(offeredPairs(none).map(pairKey)).toEqual(["gems-credits"]);
		const trades = offeredPairs({ ...none, trades: true });
		expect(trades.map(pairKey)).toEqual([
			"gems-credits",
			"refined-gems",
			"refined-credits",
			"keys-plus",
		]);
		expect(isOffered(pair("card", "keys"), trades)).toBe(false);
		expect(isOffered(pair("keys", "plus"), trades)).toBe(true);
	});
});

describe("the address", () => {
	test("each pair survives a trip through its address", () => {
		for (const each of all) {
			const query = new URL(swapHref(each), "https://titan.tf").searchParams;
			expect(pairFromAddress(query.get("pay"), query.get("get"))).toEqual({
				note: null,
				pair: each,
			});
		}
	});

	test("the need of a purchase survives with its way back", () => {
		const back = "/market/item/key?sort=price";
		for (const need of [
			{ amount: 1550, back, currency: "credits" },
			{ amount: 12, back: undefined, currency: "gems" },
		] as const) {
			const query = new URL(needHref(need), "https://titan.tf").searchParams;
			expect(query.get("get")).toBe(need.currency);
			expect(query.get("pay")).toBe(
				need.currency === "credits" ? "gems" : "refined"
			);
			expect(needFromAddress(query.get("need"), query.get("back"))).toEqual(
				need
			);
		}
	});

	test("a need anyone could write is checked", () => {
		for (const bad of [
			null,
			"",
			"credits",
			"credits-0",
			"credits--5",
			"credits-1.5",
			"plus-3",
			"gems-1e9",
			"gems-1234567890123456",
		]) {
			expect(needFromAddress(bad, "/cart")).toBeNull();
		}
		for (const bad of [
			"https://evil.example",
			"//evil.example",
			"/\\evil.example",
			"/api/auth/sign-out",
			"cart",
		]) {
			expect(needFromAddress("gems-5", bad)?.back).toBeUndefined();
			expect(
				needHref({ amount: 5, back: bad, currency: "gems" })
			).not.toContain("back=");
		}
	});

	test("half an address picks the first pair with that side", () => {
		expect(pairFromAddress(null, "plus").pair).toEqual(pair("keys", "plus"));
		expect(pairFromAddress("card", null).pair).toEqual(pair("card", "keys"));
	});

	test("no pair, or nonsense, picks nothing", () => {
		expect(pairFromAddress(null, null)).toEqual({ note: null, pair: null });
		expect(pairFromAddress("rubles", "tanks").pair).toBeNull();
		// Coloured gems change on their own page only.
		expect(pairFromAddress("redgems", "bluegems").pair).toBeNull();
	});

	test("two sides that are never exchanged say so", () => {
		expect(pairFromAddress("credits", "gems")).toEqual({
			note: "Credits can't be exchanged for Gems.",
			pair: pair("refined", "gems"),
		});
	});

	test("metal and keys for gems are not on this card", () => {
		expect(pairFromAddress("gems", "refined")).toEqual({
			note: "Refined Metal can't be bought with gems here.",
			pair: pair("gems", "credits"),
		});
		expect(isItemsForGems("gems", "refined")).toBe(true);
		expect(isItemsForGems("gems", "keys")).toBe(true);
		expect(isItemsForGems("gems", "credits")).toBe(false);
	});
});

describe("picking an asset", () => {
	test("the other side stays when the two are exchanged", () => {
		const from = pair("gems", "credits");
		expect(pickAsset(from, "pay", "refined", all)).toEqual(
			pair("refined", "credits")
		);
		expect(pickNote(from, "pay", "refined", all)).toBeNull();
	});

	test("else it changes too, and the picker says what to", () => {
		const from = pair("gems", "credits");
		expect(pickAsset(from, "get", "plus", all)).toEqual(pair("keys", "plus"));
		expect(pickNote(from, "get", "plus", all)).toBe("Pay with TF2 keys");
		expect(pickNote(from, "pay", "card", all)).toBe("You get TF2 keys");
	});

	test("a side lists only what is offered on it", () => {
		expect(assetsOf("pay", all)).toEqual(["gems", "refined", "keys", "card"]);
		expect(assetsOf("get", all)).toEqual([
			"gems",
			"credits",
			"refined",
			"keys",
			"plus",
		]);
	});
});

describe("the arrow", () => {
	test("every pair turns, or says why it does not", () => {
		for (const each of all) {
			const { pair: next, reason } = flipPair(each, all);
			expect([pairKey(each), next === null]).toEqual([
				pairKey(each),
				reason !== null,
			]);
		}
		expect(flipPair(pair("keys", "plus"), all).reason).toContain("Titan+");
		expect(flipPair(pair("card", "keys"), all).reason).toContain("card");
		expect(flipPair(pair("refined", "gems"), all).reason).toBe(
			"Refined Metal can't be bought with gems here."
		);
	});
});
