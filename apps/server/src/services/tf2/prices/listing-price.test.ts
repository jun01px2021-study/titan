// The median of backpack.tf listings, and which of them count (#1375).
import { describe, expect, test } from "bun:test";

import type { ItemSpec } from "@hype/contracts/tf2-trading/item-spec";

import {
	priceOfListings,
	salePriceOfListings,
	type WantedCopy,
} from "./listing-price";

const KEY_SCRAP = 504;
const STRANGE = 11;
const UNUSUAL = 5;
const BURNING_FLAMES = 13;

const launcher: ItemSpec = { defindex: 205, quality: "strange" };

const wanted = (
	spec: ItemSpec = launcher,
	more: Partial<WantedCopy> = {}
): WantedCopy => ({
	keyScrap: KEY_SCRAP,
	name: "Strange Rocket Launcher",
	spec,
	tool: false,
	...more,
});

interface Copy {
	attributes?: { defindex: number; float_value?: number; value?: unknown }[];
	details?: string;
	flag_cannot_craft?: boolean;
	intent?: "buy" | "sell";
	keys?: number;
	quality?: number;
	steamid?: string;
	usd?: number;
}

/** A listing asking for this much metal (in refined). */
const listing = (metal: number, copy: Copy = {}) => ({
	currencies: { keys: copy.keys, metal, usd: copy.usd },
	details: copy.details ?? "",
	intent: copy.intent ?? "sell",
	item: {
		attributes: copy.attributes,
		defindex: 205,
		flag_cannot_craft: copy.flag_cannot_craft,
		quality: copy.quality ?? STRANGE,
	},
	steamid: copy.steamid ?? "76561197960265728",
});

/** Three plain copies at 2 refined: 18 scrap. */
const PLAIN = [listing(2), listing(2), listing(2)];

describe("a key", () => {
	const key = wanted(
		{ defindex: 5021, quality: "unique" },
		{ name: "Mann Co. Supply Crate Key" }
	);
	const UNIQUE = 6;

	test("is priced in metal, usable in crafting or not", () => {
		const sold = [
			listing(63.11, { quality: UNIQUE }),
			listing(63.33, { flag_cannot_craft: true, quality: UNIQUE }),
			listing(63.22, { intent: "buy", quality: UNIQUE }),
		];
		expect(priceOfListings(sold, key)).toEqual({ listings: 3, scrap: 569 });
	});
});

describe("the median", () => {
	test("is the middle of the prices, keys turned into metal", () => {
		expect(
			priceOfListings(
				[listing(0, { keys: 1 }), listing(50), listing(4, { keys: 1 })],
				wanted()
			)
		).toEqual({ listings: 3, scrap: KEY_SCRAP });
	});

	test("lies between the two middle prices of an even number", () => {
		expect(
			priceOfListings(
				[listing(1), listing(2), listing(3), listing(2)],
				wanted()
			)
		).toEqual({ listings: 4, scrap: 18 });
	});

	test("reads refined as traders write it, half a scrap included", () => {
		expect(
			priceOfListings([listing(0.05), listing(0.05), listing(0.05)], wanted())
		).toEqual({ listings: 3, scrap: 0.5 });
		expect(
			priceOfListings([listing(1.33), listing(1.33), listing(1.33)], wanted())
		).toEqual({ listings: 3, scrap: 12 });
	});

	test("needs three listings that say the same item", () => {
		expect(priceOfListings(PLAIN.slice(1), wanted())).toBeNull();
		expect(priceOfListings([], wanted())).toBeNull();
	});

	test("skips rows it cannot read and prices in dollars", () => {
		expect(
			priceOfListings(
				[...PLAIN, null, { nope: 1 }, listing(0, { usd: 4 })],
				wanted()
			)
		).toEqual({ listings: 3, scrap: 18 });
	});
});

describe("outliers", () => {
	test("a buy order 48 times the usual price does not count", () => {
		expect(
			priceOfListings([...PLAIN, listing(2.33), listing(96)], wanted())
		).toEqual({ listings: 4, scrap: 18 });
	});

	test("nor does one far below it", () => {
		expect(priceOfListings([...PLAIN, listing(0.11)], wanted())).toEqual({
			listings: 3,
			scrap: 18,
		});
	});

	test("prices that do not agree are no price", () => {
		expect(
			priceOfListings([listing(1), listing(20), listing(400)], wanted())
		).toBeNull();
	});
});

describe("other copies", () => {
	const others: Record<string, Copy> = {
		"a low craft number": { attributes: [{ defindex: 229, value: 42 }] },
		"a killstreak": { attributes: [{ defindex: 2025, float_value: 3 }] },
		"a paint": { attributes: [{ defindex: 142, float_value: 1_315_860 }] },
		"a spell": { attributes: [{ defindex: 1009, value: 1 }] },
		"a strange part": { attributes: [{ defindex: 380, value: 10 }] },
		"a trader's word of a spell": { details: "Exorcism spell, add me!" },
		"another quality": { quality: 6 },
		"no crafting": { flag_cannot_craft: true },
		"the Australium look": { attributes: [{ defindex: 2027, value: 1 }] },
		"the Festivizer": { attributes: [{ defindex: 2053, value: 1 }] },
	};

	for (const [what, copy] of Object.entries(others)) {
		test(`one with ${what} is left out`, () => {
			expect(
				priceOfListings(
					[...PLAIN, listing(3, copy), listing(3, copy)],
					wanted()
				)
			).toEqual({ listings: 3, scrap: 18 });
		});
	}

	test("any other craft number keeps it plain", () => {
		const numbered = (value: unknown) =>
			listing(2, { attributes: [{ defindex: 229, value }] });
		expect(
			priceOfListings(
				[numbered(101), numbered(76_826), numbered(null)],
				wanted()
			)
		).toEqual({ listings: 3, scrap: 18 });
	});

	test("saying there is no paint or part keeps it plain", () => {
		const details = "Buying for 2 ref. No paint, no parts and no spells";
		expect(
			priceOfListings(
				PLAIN.map(() => listing(2, { details })),
				wanted()
			)
		).toEqual({ listings: 3, scrap: 18 });
	});
});

describe("the item's own look", () => {
	const flames = { attributes: [{ defindex: 134, float_value: 13 }] };
	const other = { attributes: [{ defindex: 134, float_value: 17 }] };

	test("an Unusual is priced by its effect", () => {
		const captain = wanted({
			defindex: 378,
			effect: BURNING_FLAMES,
			quality: "unusual",
		});
		const row = (keys: number, copy: Copy) =>
			listing(0, { ...copy, keys, quality: UNUSUAL });
		expect(
			priceOfListings(
				[row(90, flames), row(100, flames), row(110, flames), row(40, other)],
				captain
			)
		).toEqual({ listings: 3, scrap: 100 * KEY_SCRAP });
	});

	test("a killstreak weapon only by copies of the same tier", () => {
		const tier = (level: number) => ({
			attributes: [{ defindex: 2025, float_value: level }],
		});
		const special = listing(9, tier(2));
		expect(
			priceOfListings(
				[...PLAIN, special, special, special],
				wanted({ ...launcher, killstreak: 2 })
			)
		).toEqual({ listings: 3, scrap: 81 });
	});

	test("a paint can has its own paint", () => {
		const can = { attributes: [{ defindex: 142, value: 1 }], quality: 6 };
		expect(
			priceOfListings(
				[listing(5, can), listing(5, can), listing(5, can)],
				wanted(
					{ defindex: 5027, quality: "unique" },
					{ name: "Indubitably Green", tool: true }
				)
			)
		).toEqual({ listings: 3, scrap: 45 });
	});
});

describe("the price the site sells at", () => {
	/** One sell listing of each account, at these prices in refined. */
	const sellers = (...metal: number[]) =>
		metal.map((price, index) => listing(price, { steamid: `seller-${index}` }));
	const buyers = (...metal: number[]) =>
		metal.map((price, index) =>
			listing(price, { intent: "buy", steamid: `buyer-${index}` })
		);

	test("is the median over five or more sellers", () => {
		expect(salePriceOfListings(sellers(2, 2, 3, 4, 4), wanted())).toEqual({
			listings: 5,
			scrap: 27,
		});
		expect(salePriceOfListings(sellers(2, 2, 2, 2), wanted())).toBeNull();
	});

	test("counts an account once, at its lowest price", () => {
		const same = Array.from({ length: 9 }, () => listing(2));
		expect(salePriceOfListings(same, wanted())).toBeNull();
		expect(
			salePriceOfListings(
				[...sellers(2, 2, 2, 2, 2), listing(5, { steamid: "seller-0" })],
				wanted()
			)
		).toEqual({ listings: 5, scrap: 18 });
	});

	test("buy orders never lower it, however many there are", () => {
		const low = buyers(0.11, 0.11, 0.11, 0.11, 0.11, 0.11, 0.11);
		expect(
			salePriceOfListings([...sellers(2, 2, 2, 2, 2), ...low], wanted())
		).toEqual({ listings: 5, scrap: 18 });
		expect(salePriceOfListings(low, wanted())).toBeNull();
	});

	test("buyers who pay more raise it", () => {
		expect(
			salePriceOfListings(
				[...sellers(2, 2, 2, 2, 2), ...buyers(3, 3, 3, 3, 3, 3)],
				wanted()
			)
		).toEqual({ listings: 5, scrap: 27 });
	});

	test("sellers who do not agree are no price", () => {
		expect(
			salePriceOfListings(
				sellers(0.11, 0.11, 0.11, 0.11, 0.11, 2, 2, 2),
				wanted()
			)
		).toBeNull();
	});
});
