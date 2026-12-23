import { describe, expect, test } from "bun:test";
import { PRESENT_NAME } from "@hype/contracts/gift-wrap";

import { withCopy } from "./item-copies";

const TITLE = {
	description: "A title.",
	id: "copy-1",
	image: "art/items/title.webp",
	itemId: "item-1",
	name: "Collector",
	price: 500,
	quality: "Rare",
};
const COPY = {
	level: 42,
	serial: 7,
	unusual: { id: 13, name: "Burning Flames" },
};
const wrap = (self: boolean) => ({
	at: "2026-12-23T00:00:00.000Z",
	by: null,
	self,
});

describe("withCopy", () => {
	test("puts the copy's own fields next to the item's", () => {
		expect(withCopy(TITLE, COPY)).toEqual({ ...TITLE, ...COPY });
	});

	test("an item without a copy stays as it is", () => {
		expect(withCopy(TITLE, undefined)).toEqual(TITLE);
	});

	test("your own present shows the item in it", () => {
		const own = { ...COPY, wrap: wrap(true) };
		expect(withCopy(TITLE, own)).toEqual({ ...TITLE, ...own });
	});

	test("somebody else's present says nothing about the item in it", () => {
		const shown = withCopy(TITLE, { wrap: wrap(false) });
		expect(shown).toMatchObject({ id: "copy-1", itemId: "", price: 500 });
		expect(shown.name).toBe(PRESENT_NAME);
		expect(JSON.stringify(shown)).not.toContain("Collector");
		expect(JSON.stringify(shown)).not.toContain("title.webp");
		// Only the fields the item has: an answer's shape stays the same.
		expect(shown).not.toHaveProperty("function");
	});
});
