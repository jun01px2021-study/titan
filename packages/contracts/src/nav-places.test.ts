/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import type { NavLayout } from "./nav-layout";
import {
	arrangePlaces,
	hideInPlace,
	isDefaultPlaces,
	movePlace,
	type PlaceRules,
	placeIn,
	placeOf,
} from "./nav-places";

const NOW = new Date("2026-12-23T10:00:00.000Z");
const rules: PlaceRules = {
	fits: (id, place) => !id.startsWith("menu.") || place === "main",
	holds: { "menu.help": "help" },
	places: {
		help: ["help", "support", "docs"],
		main: ["shop", "arcade", "plus"],
		menu: ["insights", "menu.help"],
	},
};
// Every item holds a place of its own, most of them empty.
const TREE = {
	bank: ["orders", "ledger"],
	inventory: ["tickets"],
	ledger: [],
	market: [],
	orders: [],
	shop: ["items", "gifts"],
};
const tree: PlaceRules = {
	holds: Object.fromEntries(Object.keys(TREE).map((id) => [id, placeIn(id)])),
	places: {
		main: ["market", "inventory", "bank", "shop"],
		menu: ["settings"],
		...Object.fromEntries(
			Object.entries(TREE).map(([id, ids]) => [placeIn(id), ids])
		),
	},
};
const shape = (layout: NavLayout | null) =>
	Object.fromEntries(
		Object.entries(arrangePlaces(layout, tree))
			.filter(([, { all: ids }]) => ids.length > 0)
			.map(([place, { all: ids }]) => [place, ids])
	);
const put = (
	layout: NavLayout | null,
	id: string,
	place: string,
	after: string | null
) => movePlace(layout, tree, { after, id, now: NOW, place });
const of = (sections: NavLayout["sections"]): NavLayout => ({
	sections,
	updatedAt: "2026-12-01T00:00:00.000Z",
	version: 1,
});
const all = (layout: NavLayout | null) =>
	Object.fromEntries(
		Object.entries(arrangePlaces(layout, rules)).map(([k, v]) => [k, v.all])
	);
const move = (
	layout: NavLayout | null,
	id: string,
	place: string,
	after: string | null
) => movePlace(layout, rules, { after, id, now: NOW, place });

describe("movePlace", () => {
	test("within a place", () => {
		const next = move(null, "plus", "main", null);
		expect(all(next).main).toEqual(["plus", "shop", "arcade"]);
		expect(next?.updatedAt).toBe(NOW.toISOString());
	});

	test("from a submenu to the sidebar and back to where it was", () => {
		const out = move(null, "support", "main", "shop");
		expect(all(out)).toEqual({
			help: ["help", "docs"],
			main: ["shop", "support", "arcade", "plus"],
			menu: ["insights", "menu.help"],
		});
		expect(placeOf(out, rules, "support")).toBe("main");
		const back = move(out, "support", "help", "help");
		expect(all(back)).toEqual(all(null));
		expect(isDefaultPlaces(back, rules)).toBe(true);
	});

	test("a whole submenu goes to the sidebar, not into another submenu", () => {
		const out = move(null, "menu.help", "main", "plus");
		expect(all(out).main?.at(-1)).toBe("menu.help");
		expect(all(out).menu).toEqual(["insights"]);
		expect(move(null, "menu.help", "help", null)).toBeNull();
	});

	test("the hidden mark goes along", () => {
		const hidden = hideInPlace(null, rules, {
			hidden: true,
			id: "docs",
			now: NOW,
		});
		const out = move(hidden, "docs", "main", null);
		expect(arrangePlaces(out, rules)).toMatchObject({
			main: { hidden: ["docs"] },
		});
		expect(out?.sections.some((s) => s.id === "help")).toBe(false);
	});

	test("nothing to do gives the same layout back", () => {
		const layout = of([]);
		expect(move(layout, "arcade", "main", "shop")).toBe(layout);
		expect(move(layout, "arcade", "main", "arcade")).toBe(layout);
		expect(move(layout, "arcade", "main", "nope")).toBe(layout);
		expect(move(layout, "nope", "main", null)).toBe(layout);
		expect(move(layout, "arcade", "nowhere", null)).toBe(layout);
	});

	test("keeps what a newer client saved", () => {
		const layout = of([
			{ hidden: ["later"], id: "main", order: ["shop", "later", "arcade"] },
			{ hidden: [], id: "future", order: ["x"] },
		]);
		const next = move(layout, "insights", "main", "arcade");
		expect(next?.sections).toContainEqual({
			hidden: [],
			id: "future",
			order: ["x"],
		});
		const main = next?.sections.find((s) => s.id === "main");
		expect(main?.order).toEqual([
			"shop",
			"later",
			"arcade",
			"insights",
			"plus",
		]);
		expect(main?.hidden).toEqual(["later"]);
		expect(all(next).main).not.toContain("later");
	});
});

describe("arrangePlaces", () => {
	test("an item listed twice is in one place only", () => {
		const layout = of([
			{ hidden: [], id: "main", order: ["shop", "arcade", "plus"] },
			{ hidden: [], id: "help", order: ["shop", "help"] },
		]);
		expect(all(layout).main).toEqual(["arcade", "plus"]);
		expect(all(layout).help).toEqual(["shop", "help", "support", "docs"]);
	});

	test("a place an item does not fit is ignored", () => {
		const layout = of([{ hidden: [], id: "help", order: ["menu.help"] }]);
		expect(all(layout)).toEqual(all(null));
	});

	test("leaves out what the viewer may not see; a locked item shows", () => {
		const layout = of([{ hidden: ["shop", "plus"], id: "main", order: [] }]);
		const { main } = arrangePlaces(layout, rules, {
			locked: new Set(["shop"]),
			sees: (id) => id !== "arcade",
		});
		expect(main).toEqual({
			all: ["shop", "plus"],
			hidden: ["plus"],
			shown: ["shop"],
		});
	});
});

describe("two levels", () => {
	test("a subitem moves up in its group, to another group and out", () => {
		expect(shape(put(null, "ledger", "in.bank", null))["in.bank"]).toEqual([
			"ledger",
			"orders",
		]);
		const other = put(null, "orders", "in.shop", "items");
		expect(shape(other)["in.shop"]).toEqual(["items", "orders", "gifts"]);
		expect(shape(other)["in.bank"]).toEqual(["ledger"]);
		const out = put(null, "orders", "main", "bank");
		expect(shape(out).main).toEqual([
			"market",
			"inventory",
			"bank",
			"orders",
			"shop",
		]);
		expect(isDefaultPlaces(put(out, "orders", "in.bank", null), tree)).toBe(
			true
		);
	});

	test("a main item goes under another with its subitems, and back", () => {
		const under = put(null, "bank", "in.shop", "items");
		expect(shape(under)).toEqual({
			"in.inventory": ["tickets"],
			"in.shop": ["items", "bank", "orders", "ledger", "gifts"],
			main: ["market", "inventory", "shop"],
			menu: ["settings"],
		});
		expect(placeOf(under, tree, "orders")).toBe("in.shop");
		const back = put(under, "bank", "main", "inventory");
		expect(isDefaultPlaces(back, tree)).toBe(true);
	});

	test("what was put under an item the viewer lost stands in its place", () => {
		const layout = put(null, "settings", "in.bank", "orders");
		const places = arrangePlaces(layout, tree, {
			sees: (id) => id !== "bank",
		});
		expect(places).toMatchObject({
			"in.bank": { all: [] },
			main: { all: ["market", "inventory", "settings", "shop"] },
		});
	});

	test("an item without subitems can hold some", () => {
		const layout = put(null, "ledger", "in.market", null);
		expect(shape(layout)["in.market"]).toEqual(["ledger"]);
	});

	test("nothing goes under a subitem or under itself", () => {
		expect(put(null, "items", "in.orders", null)).toBeNull();
		expect(put(null, "bank", "in.bank", null)).toBeNull();
	});

	test("two items saved under each other both still show", () => {
		const layout = of([
			{ hidden: [], id: "in.bank", order: ["shop"] },
			{ hidden: [], id: "in.shop", order: ["bank"] },
		]);
		const shown = Object.values(shape(layout)).flat().toSorted();
		expect(shown).toEqual(Object.values(shape(null)).flat().toSorted());
	});

	test("the hidden mark stays with a subitem wherever its main item goes", () => {
		const hidden = hideInPlace(null, tree, { hidden: true, id: "orders" });
		const under = put(hidden, "bank", "in.shop", null);
		const stepped = put(under, "gifts", "in.shop", null);
		expect(arrangePlaces(stepped, tree)).toMatchObject({
			"in.shop": { hidden: ["orders"] },
		});
	});

	test("a sidebar saved before new items keeps its order, new ones first", () => {
		const layout = of([
			{ hidden: ["inventory"], id: "main", order: ["shop", "inventory"] },
		]);
		expect(shape(layout).main).toEqual(["market", "shop", "inventory", "bank"]);
		expect(arrangePlaces(layout, tree)).toMatchObject({
			main: { hidden: ["inventory"] },
		});
	});
});

test("hideInPlace: not a locked item, and only once", () => {
	const locked = new Set(["shop"]);
	expect(
		hideInPlace(null, rules, { hidden: true, id: "shop", locked })
	).toBeNull();
	const once = hideInPlace(null, rules, { hidden: true, id: "help" });
	expect(isDefaultPlaces(once, rules)).toBe(false);
	expect(hideInPlace(once, rules, { hidden: true, id: "help" })).toBe(once);
	const shown = hideInPlace(once, rules, { hidden: false, id: "help" });
	expect(isDefaultPlaces(shown, rules)).toBe(true);
});
