/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import { type Deal, drawnLast, orderDeals, tileSize } from "./deal-layout";

const deal = (id: string, extra: Partial<Deal> = {}): Deal => ({
	description: "",
	featured: false,
	id,
	image: "",
	legacyId: null,
	levelRange: null,
	name: id,
	ownPicture: false,
	parentId: null,
	pinned: false,
	previewable: false,
	price: 1000,
	quality: "Rare",
	sale: 0.2,
	salePrice: 800,
	type: "Consumable",
	typeExplanation: null,
	...extra,
});

const ids = (items: Deal[]) => items.map((item) => item.id);

describe("the large deal", () => {
	test("is the one staff pinned", () => {
		const items = [
			deal("a", { ownPicture: true }),
			deal("b", { pinned: true }),
		];
		expect(ids(orderDeals(items))).toEqual(["b", "a"]);
	});
	test("else an own picture, then quality, then discount", () => {
		const items = [
			deal("shared", { quality: "Titanium" }),
			deal("plain", { ownPicture: true }),
			deal("epic", { ownPicture: true, quality: "Epic" }),
			deal("cheaper", { ownPicture: true, quality: "Epic", sale: 0.4 }),
		];
		expect(ids(orderDeals(items))).toEqual([
			"cheaper",
			"shared",
			"plain",
			"epic",
		]);
		expect(orderDeals([])).toEqual([]);
	});
});

describe("tile sizes", () => {
	const row = (screen: "desktop" | "tablet", count: number) =>
		Array.from({ length: count }, (_, i) => tileSize(screen, count, i)).join(
			""
		);
	test("follow the number of deals", () => {
		expect(row("desktop", 6)).toBe("LWSSSS");
		expect(row("desktop", 4)).toBe("WSSS");
		expect(row("desktop", 2)).toBe("WW");
		expect(row("tablet", 3)).toBe("WSS");
		expect(row("desktop", 8)).toBe("LWSSSSSS");
	});
	test("five deals: the two biggest discounts are wide, the second closes", () => {
		expect(row("desktop", 5)).toBe("LWWSS");
		expect(drawnLast(5, 2)).toBe(true);
		expect(drawnLast(5, 1)).toBe(false);
		expect(row("tablet", 5)).toBe("LSSSS");
	});
	test("four to six deals leave no hole in a tablet's four columns", () => {
		const cells = { L: 4, S: 1, W: 2 };
		for (const count of [4, 5, 6]) {
			const total = Array.from(
				{ length: count },
				(_, i) => cells[tileSize("tablet", count, i)]
			).reduce((sum, n) => sum + n, 0);
			expect(total % 4).toBe(0);
		}
		expect(row("tablet", 6)).toBe("LWWWSS");
		expect(drawnLast(6, 1)).toBe(false);
	});
});
