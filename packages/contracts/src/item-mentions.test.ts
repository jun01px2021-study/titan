import { describe, expect, test } from "bun:test";

import {
	type ItemTarget,
	itemTargetHref,
	itemTargetOf,
	itemToken,
	mapItemMentions,
	plainItemMentions,
	readItemMentions,
} from "./item-mentions";
import { plainMentions } from "./mentions";

const ID = "5f2b8c1d9e7a4b3c2d1e0f9a";

describe("item addresses", () => {
	test("every place reads back from its own address", () => {
		const targets: ItemTarget[] = [
			{ place: "catalog", ref: ID },
			{ place: "catalog", ref: "3201" },
			{ place: "copy", ref: "4821" },
			{ place: "gifts", ref: ID },
			{ place: "market", ref: ID },
			{ place: "shop", ref: ID },
			{ place: "supply", ref: ID },
		];
		for (const target of targets) {
			expect(itemTargetOf(itemTargetHref(target))).toEqual(target);
		}
	});

	test("a catalog address may carry the item's name", () => {
		expect(itemTargetOf("/items/3201-the-scout")).toEqual({
			place: "catalog",
			ref: "3201",
		});
	});

	test("other addresses name no item", () => {
		for (const href of [
			"/items",
			"/items/new",
			"/item/0",
			`/item/${ID}`,
			"/shop",
			"/shop?look=hat",
			`/shop?item=${ID}&x=1`,
			`https://example.com/items/${ID}`,
			"/u/76561198000000101",
		]) {
			expect(itemTargetOf(href)).toBeNull();
		}
	});
});

describe("items in a text", () => {
	test("a name with brackets and stars reads back whole", () => {
		const token = itemToken("Hat [Rare] *new*", { place: "shop", ref: ID });
		expect(token).toBe(`#[Hat (Rare) \\*new\\*](/shop?item=${ID})`);
		expect(readItemMentions(`look ${token}!`)).toEqual([
			{ name: "Hat (Rare) *new*", place: "shop", ref: ID },
		]);
	});

	test("an @ in an item's name cannot mention a player", () => {
		expect(itemToken("@admin hat", { place: "copy", ref: "7" })).toBe(
			"#[admin hat](/item/7)"
		);
	});

	test("old !item texts name the catalog item", () => {
		expect(readItemMentions(`!item 42 and (!item ${ID})`)).toEqual([
			{ name: "", place: "catalog", ref: "42" },
			{ name: "", place: "catalog", ref: ID },
		]);
	});

	test("code, plain links and other words stay text", () => {
		const text =
			"`!item 42` [Hat](/items/42) mail!item 42 !item the one #[x](/u/1)";
		expect(readItemMentions(text)).toEqual([]);
		expect(mapItemMentions(text, () => "X")).toBe(text);
	});

	test("each item once, at most the limit", () => {
		const tokens = [1, 2, 2, 3].map((n) =>
			itemToken(`Item ${n}`, { place: "catalog", ref: String(n) })
		);
		expect(readItemMentions(tokens.join(" "), 2).map((i) => i.ref)).toEqual([
			"1",
			"2",
		]);
	});

	test("a plain line shows the name", () => {
		const token = itemToken("Golden Pan", { place: "copy", ref: "9" });
		expect(plainItemMentions(`mine: ${token}`)).toBe("mine: Golden Pan");
		const both = `@[Sam](/u/76561198000000101) see ${token}`;
		expect(plainMentions(both)).toBe("@Sam see Golden Pan");
	});
});
