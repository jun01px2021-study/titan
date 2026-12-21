import { describe, expect, test } from "bun:test";

import { cardViewerItems } from "./card-art-items";
import type { CardSeries } from "./types";

type Card = CardSeries["cards"][number];

const card = (itemId: string, count: number, extra: Partial<Card> = {}) =>
	({
		count,
		description: "",
		fullImage: `/cards/${itemId}_full.jpg`,
		function: "",
		image: `/cards/${itemId}.png`,
		itemId,
		legacyId: null,
		limited: false,
		name: `Card ${itemId}`,
		price: 0,
		quality: "Rare",
		sale: 0,
		type: "Trading Card",
		...extra,
	}) as Card;

const set = (id: number, title: string, cards: Card[]): CardSeries => ({
	cards,
	craftable: false,
	id,
	owned: cards.filter((c) => c.count > 0).length,
	title,
	total: cards.length,
});

describe("cardViewerItems", () => {
	const base = {
		fullImage: "/cards/b1_full.jpg",
		itemId: "b1",
		name: "Base card",
	};
	const one = set(1, "Series 1", [card("a1", 2), card("a2", 0)]);
	const five = set(5, "Series 5", [card("s1", 1, { base })]);

	test("steps through owned cards with name, set, rarity and count", () => {
		const items = cardViewerItems([one], [one], null);
		expect(items.map((i) => i.id)).toEqual(["a1"]);
		expect(items[0]).toMatchObject({
			caption: "Card a1",
			meta: "Series 1 · Rare · You have 2",
			src: "/cards/a1_full.jpg",
			thumb: "/cards/a1.png",
		});
	});

	test("adds the base card a Based on chip opens", () => {
		const items = cardViewerItems([one, five], [five], null);
		expect(items.map((i) => i.id)).toEqual(["s1", "b1"]);
		expect(items[1]?.src).toBe("/cards/b1_full.jpg");
	});

	test("a base card in a set uses that set's facts", () => {
		const owner = set(2, "Series 2", [card("b1", 3)]);
		const items = cardViewerItems([owner, five], [five], null);
		expect(items[1]?.meta).toBe("Series 2 · Rare · You have 3");
	});

	test("opens the linked card even when it is not owned", () => {
		const items = cardViewerItems([one], [], "a2");
		expect(items).toHaveLength(1);
		expect(items[0]?.meta).toBe("Series 1 · Rare · Not in your collection");
	});

	test("leaves out cards without full art", () => {
		const bare = set(3, "Series 3", [card("c1", 1, { fullImage: "" })]);
		expect(cardViewerItems([bare], [bare], "c1")).toEqual([]);
	});
});
