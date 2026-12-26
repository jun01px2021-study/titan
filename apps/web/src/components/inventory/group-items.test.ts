/// <reference types="bun" />
// "Group same items" (#1624): the choice, what the server is asked, and what
// tells the copies of one item apart.
import { afterEach, describe, expect, test } from "bun:test";

import { copyFacts } from "./copy-facts";
import {
	copiesView,
	type GridView,
	isFirstView,
	pageParams,
} from "./grid-view";
import { readGroupItems, writeGroupItems } from "./group-items";
import type { InventoryRow } from "./types";

const VIEW: GridView = {
	book: "",
	broken: "",
	category: "Any",
	fresh: false,
	gender: "",
	item: "",
	map: "",
	mode: "inspect",
	order: 1,
	quality: "",
	search: "",
	shiny: false,
	tradable: false,
	unusual: false,
};
const ROW: InventoryRow = {
	count: 1,
	description: "",
	favourite: false,
	function: "",
	id: "6b17c15cc0fdef37b62cd289",
	image: "",
	itemId: "6b17c15cc0fdef37b62cd290",
	legacyId: 7,
	limited: false,
	name: "Robot Scattergun",
	price: 0,
	quality: "Rare",
	sale: 0,
	type: "Custom Weapon",
};

const browser = globalThis as { window?: unknown };
const realWindow = browser.window;

/** A browser whose storage works, or throws as in a blocked private window. */
function openBrowser(blocked = false) {
	const saved = new Map<string, string>();
	const guard = () => {
		if (blocked) {
			throw new Error("blocked");
		}
	};
	browser.window = {
		localStorage: {
			getItem: (key: string) => {
				guard();
				return saved.get(key) ?? null;
			},
			removeItem: (key: string) => {
				guard();
				saved.delete(key);
			},
			setItem: (key: string, value: string) => {
				guard();
				saved.set(key, value);
			},
		},
	};
}

afterEach(() => {
	browser.window = realWindow;
});

describe("the choice", () => {
	test("is off, then kept", () => {
		openBrowser();
		expect(readGroupItems()).toBe(false);
		writeGroupItems(true);
		expect(readGroupItems()).toBe(true);
		writeGroupItems(false);
		expect(readGroupItems()).toBe(false);
	});

	test("holds for the visit where the browser keeps nothing", () => {
		openBrowser(true);
		writeGroupItems(true);
		expect(readGroupItems()).toBe(true);
		writeGroupItems(false);
		expect(readGroupItems()).toBe(false);
	});
});

describe("what the server is asked", () => {
	test("grouped, with the presents; not the speed favourite page", () => {
		const grouped = pageParams({ ...VIEW, mode: "group", presents: true }, 2);
		expect(grouped).toMatchObject({ mode: "group", page: 2, presents: 1 });
		expect(pageParams({ ...VIEW, mode: "group" }, 1).presents).toBeUndefined();
	});

	test("the server page's first page is not used for the other mode", () => {
		expect(isFirstView(VIEW, "inspect")).toBe(true);
		expect(isFirstView({ ...VIEW, mode: "group" }, "inspect")).toBe(false);
		expect(isFirstView({ ...VIEW, search: "tag" }, "inspect")).toBe(false);
		expect(isFirstView({ ...VIEW, map: "Coal Town" }, "inspect")).toBe(false);
	});

	test("the server is asked for the kept weapons of a map (#1652)", () => {
		expect(pageParams(VIEW, 1).map).toBeUndefined();
		expect(pageParams({ ...VIEW, map: "Coal Town" }, 1).map).toBe("Coal Town");
	});

	test("the copies of one item, with the filters that are on", () => {
		const view = copiesView(
			{ ...VIEW, fresh: true, mode: "group", presents: true, search: "robot" },
			ROW.itemId
		);
		expect(pageParams(view, 1)).toMatchObject({
			item: ROW.itemId,
			mode: "inspect",
			presents: undefined,
			search: "robot",
			shiny: "none",
			unseen: 1,
			unusual: "none",
		});
	});

	test("a stack opens its own copies: plain, or of one effect (#1724)", () => {
		const grouped: GridView = { ...VIEW, mode: "group", unusual: true };
		expect(pageParams(grouped, 1).unusual).toBe("any");
		expect(pageParams(VIEW, 1).unusual).toBeUndefined();
		const effect = { id: 13, name: "Burning Flames" };
		const unusual = copiesView(grouped, ROW.itemId, { unusual: effect });
		expect(pageParams(unusual, 1).unusual).toBe("13");
		expect(pageParams(copiesView(VIEW, ROW.itemId), 1).unusual).toBe("none");
	});

	test("the Shiny copies are a stack of their own (#313)", () => {
		const grouped: GridView = { ...VIEW, mode: "group", shiny: true };
		expect(pageParams(grouped, 1).shiny).toBe("only");
		expect(pageParams(VIEW, 1).shiny).toBeUndefined();
		const shiny = copiesView(VIEW, ROW.itemId, { shiny: true });
		expect(pageParams(shiny, 1)).toMatchObject({
			shiny: "only",
			unusual: "none",
		});
		expect(isFirstView({ ...VIEW, shiny: true }, "inspect")).toBe(false);
	});

	test("the copies you wrapped are a stack of their own (#1778)", () => {
		const hats: GridView = { ...VIEW, category: "Hat", mode: "group" };
		expect(copiesView(hats, ROW.itemId).category).toBe("Hat");
		expect(
			pageParams(copiesView(hats, ROW.itemId, { wrapped: true }), 1)
		).toMatchObject({ category: "Present", item: ROW.itemId, unusual: "none" });
	});
});

describe("what tells a copy apart", () => {
	test("level first, then the serial, the effect, the paint, the wear", () => {
		expect(
			copyFacts({
				...ROW,
				favourite: true,
				level: 42,
				serial: 8_476_412,
				unusual: { id: 3, name: "Burning Flames" } as InventoryRow["unusual"],
				wear: { left: 212, max: 400, name: "Field-Tested", percent: 53 },
			})
		).toEqual([
			"Level 42",
			"#8,476,412",
			"Unusual Effect: Burning Flames",
			"Field-Tested, 212 of 400",
			"Favourite",
		]);
	});

	test("a copy with nothing of its own goes by its name", () => {
		expect(copyFacts({ ...ROW, level: null, serial: null })).toEqual([
			"Robot Scattergun",
		]);
	});
});
