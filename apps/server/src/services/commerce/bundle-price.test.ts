// What a bundle costs: the shares add up to the price, what a player owns
// comes off, and no copy costs more than it does alone.
import { describe, expect, test } from "bun:test";

import { type BundlePart, quoteBundle, shareOut } from "./bundle-price";

const part = (id: string, over: Partial<BundlePart> = {}): BundlePart => ({
	id,
	once: true,
	price: 1000,
	quantity: 1,
	salePrice: 1000,
	...over,
});

const sum = (values: readonly number[]) => values.reduce((a, b) => a + b, 0);

describe("shareOut", () => {
	test("splits to the cent, the odd cents to the largest remainders", () => {
		expect(shareOut(100, [1, 1, 1])).toEqual([34, 33, 33]);
		expect(shareOut(10, [3, 1])).toEqual([8, 2]);
		expect(sum(shareOut(90_001, [7, 11, 13, 17, 19, 23]))).toBe(90_001);
	});

	test("nothing to split by is nothing for anybody", () => {
		expect(shareOut(100, [0, 0])).toEqual([0, 0]);
		expect(shareOut(100, [])).toEqual([]);
	});
});

describe("quoteBundle", () => {
	const set = [
		part("a"),
		part("b"),
		part("c", { price: 2000, salePrice: 2000 }),
	];

	test("a player with none of it pays the bundle's price", () => {
		expect(quoteBundle(set, 2000)).toEqual({
			fullPrice: 4000,
			lines: [
				{ id: "a", price: 500 },
				{ id: "b", price: 500 },
				{ id: "c", price: 1000 },
			],
			owned: [],
			price: 2000,
		});
	});

	test("what they have comes off with its share", () => {
		const quote = quoteBundle(set, 2000, (id) => id === "c");
		expect(quote).toMatchObject({ fullPrice: 2000, owned: ["c"], price: 1000 });
		expect(quote.lines.map(({ id }) => id)).toEqual(["a", "b"]);
	});

	test("with all of it there is nothing to buy", () => {
		expect(quoteBundle(set, 2000, () => true)).toEqual({
			fullPrice: 0,
			lines: [],
			owned: ["a", "b", "c"],
			price: 0,
		});
	});

	test("an item used up is sold again, every copy of it", () => {
		const keys = part("key", { once: false, quantity: 3 });
		const quote = quoteBundle([keys], 1500, () => true);
		expect(quote).toMatchObject({ fullPrice: 3000, owned: [], price: 1500 });
		expect(quote.lines).toHaveLength(3);
	});

	test("an item on sale never costs more in the bundle than alone", () => {
		const quote = quoteBundle([part("a", { salePrice: 100 }), part("b")], 1500);
		expect(quote.lines).toEqual([
			{ id: "a", price: 100 },
			{ id: "b", price: 750 },
		]);
		expect(quote.price).toBe(850);
	});
});
