/// <reference types="bun" />
import { describe, expect, test } from "bun:test";
import {
	COLOURED_GEM_CHANGE_MAX,
	COLOURED_GEM_CHANGE_RATE,
} from "@hype/contracts/coloured-gem-rules";

import { assetsOf, flipPair, pairKey, pickAsset } from "../swap/pairs";
import {
	COLOUR_PAIRS,
	colourChoices,
	colourQuote,
	gemBalances,
	gemsOf,
} from "./gem-math";

const [redToBlue] = COLOUR_PAIRS;
if (!redToBlue) {
	throw new Error("no colours");
}
const quote = (raw: string, balance: number) =>
	colourQuote(redToBlue, raw, balance);

describe("changing the colour of gems (#184)", () => {
	test("three of one colour make one of another; the rest stays", () => {
		expect([0, 2, 3, 5, 6].map((has) => quote("", has).max)).toEqual([
			0, 0, 3, 3, 6,
		]);
		expect(quote("6", 7)).toEqual({
			amount: 6,
			closed: false,
			get: 2,
			max: 6,
			pay: 6,
			ready: true,
			reason: null,
		});
	});

	test("nothing typed: nothing to do, and nothing to complain about", () => {
		expect(quote("", 7)).toMatchObject({ ready: false, reason: null });
	});

	test("only whole changes, and it names the nearest ones", () => {
		expect(quote("4", 7)).toMatchObject({
			get: 0,
			ready: false,
			reason: "3 red gems make 1 blue gem, so pay 3 or 6.",
		});
		expect(quote("1", 7).reason).toEndWith("so pay 3.");
		expect(quote("7", 8).reason).toEndWith("so pay 6.");
	});

	test("never more than there is, or than one change takes", () => {
		expect(quote("9", 7).reason).toBe("You have 7 red gems.");
		expect(quote("3", 2)).toMatchObject({
			closed: true,
			ready: false,
			reason: "You need 3 red gems for 1 blue gem. You have 2.",
		});
		const most = COLOURED_GEM_CHANGE_RATE * COLOURED_GEM_CHANGE_MAX;
		expect(quote(String(most), most * 2)).toMatchObject({
			get: COLOURED_GEM_CHANGE_MAX,
			max: most,
			ready: true,
		});
		expect(quote(String(most + 3), most * 2).reason).toBe(
			"The most in one change is 3,000 red gems."
		);
	});

	test("one tap picks whole changes the balance pays for", () => {
		expect(colourChoices(33).map((choice) => choice.amount)).toEqual([
			3, 15, 30,
		]);
		expect(colourChoices(0)).toEqual([]);
	});

	test("a colour the answer does not have reads zero", () => {
		expect(gemsOf(undefined, "red")).toEqual({ balance: 0, earnedToday: 0 });
		expect(
			gemBalances({
				colours: [{ balance: 7, colour: "green", earnedToday: 0 }],
				owned: [],
				resetsAt: "2026-12-26T00:00:00.000Z",
			})
		).toEqual({ bluegems: 0, greengems: 7, redgems: 0, yellowgems: 0 });
	});
});

describe("the four colours on the swap card (#2026)", () => {
	test("each side lists all four, and every pair turns around", () => {
		const four = ["redgems", "bluegems", "greengems", "yellowgems"] as const;
		expect(assetsOf("pay", COLOUR_PAIRS)).toEqual([...four]);
		expect(assetsOf("get", COLOUR_PAIRS)).toEqual([...four]);
		for (const pair of COLOUR_PAIRS) {
			const { pair: turned } = flipPair(pair, COLOUR_PAIRS);
			expect(turned && pairKey(turned)).toBe(`${pair.get}-${pair.pay}`);
		}
	});

	test("picking the colour of the other side swaps the two", () => {
		for (const pair of COLOUR_PAIRS) {
			const turned = `${pair.get}-${pair.pay}`;
			const byPay = pickAsset(pair, "pay", pair.get, COLOUR_PAIRS);
			const byGet = pickAsset(pair, "get", pair.pay, COLOUR_PAIRS);
			expect([byPay, byGet].map(pairKey)).toEqual([turned, turned]);
		}
	});
});
