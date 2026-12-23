// The Unusual copies of a won pot or a trade, as a feed post stores them
// (./held-items.ts, #1621).
import { describe, expect, test } from "bun:test";

import { itemRefOf } from "./held-items";
import { groupRefs } from "./item-refs";

const TITLE = "65f0000000000000000000a1";

describe("Unusual copies in a post", () => {
	test("each keeps its effect, and different ones stay apart", () => {
		const flames = { effect: "Burning Flames", itemId: TITLE };
		const beams = { effect: "Sunbeams", itemId: TITLE };
		const plain = { itemId: TITLE };
		const copies = [
			{ ...flames, serial: 7 },
			{ ...beams, serial: 8 },
			{ ...flames, serial: 9 },
		];
		expect(groupRefs(copies, new Set())).toEqual(copies);
		expect(groupRefs([flames, beams, flames, plain], new Set())).toEqual([
			{ count: 2, ...flames },
			beams,
			plain,
		]);
	});

	test("a held copy is stored with its effect, a present without", () => {
		const held = { itemId: TITLE, serial: 7, unusual: 13 };
		expect(itemRefOf(held)).toEqual({
			effect: "Burning Flames",
			itemId: TITLE,
			serial: 7,
		});
		expect(itemRefOf({ ...held, wrap: {} })).toEqual({ serial: 7 });
	});
});
