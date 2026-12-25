/// <reference types="bun" />
// A wish ("open this chest", #2030) is done once, however often it is asked or
// read: a chest that opens twice cannot be given back.
import { afterEach, expect, test } from "bun:test";

import {
	type ItemWish,
	itemNow,
	takeWish,
	wishEnded,
	wishKey,
} from "./item-now";

const CHEST: ItemWish = { copyId: "copy", itemId: "chest", want: "now" };

afterEach(wishEnded);

test("a wish is taken once", () => {
	itemNow(CHEST);
	expect(takeWish(CHEST)).toBe(true);
	expect(takeWish(CHEST)).toBe(false);
});

test("a second press while the first is going on does nothing", () => {
	const again = { ...CHEST };
	itemNow(CHEST);
	itemNow(again);
	expect(takeWish(again)).toBe(false);
	expect(takeWish(CHEST)).toBe(true);
	itemNow(again);
	expect(takeWish(again)).toBe(false);
	wishEnded();
	itemNow(again);
	expect(takeWish(again)).toBe(true);
});

test("a copy is named by its own id, an item by its item id", () => {
	expect(wishKey(CHEST)).toBe("copy");
	expect(wishKey({ itemId: "chest" })).toBe("chest");
});
