/// <reference types="bun" />
// The filters and the sort of the TF2 item picker (#1910).
import { describe, expect, test } from "bun:test";
import { titanTauntDefindex } from "@hype/contracts/taunts";
import type { ClassCatalog } from "@hype/tf-stage";

import type { SlotId } from "./loadout-kit";
import { type PoolItem, poolFor, searchPool } from "./loadout-pool";
import { parseMarks, withFavourite, withRecent } from "./picker-marks";
import {
	filterPool,
	firstOrder,
	hiddenMedals,
	type ItemOrder,
	itemKey,
	NO_FILTERS,
	offerOf,
	type PickMarks,
	type PoolFilters,
	poolSize,
	sortPool,
	usableFilters,
} from "./pool-filters";
import { POOL_LISTS } from "./pool-list-memory";

const hat = (n: string, more: object = {}) => ({
	i: n,
	m: n,
	n,
	s: "cosmetic",
	...more,
});
const gun = (n: string, more: object = {}) => ({
	c: 1,
	i: n,
	m: n,
	n,
	s: "primary",
	...more,
});

const SOLDIER: ClassCatalog = {
	class: "soldier",
	items: {
		18: gun("Rocket Launcher", { f: 1, k: "stock" }),
		50: hat("Prussian Pickelhaube", { c: 1, p: 1, r: ["hat"] }),
		127: gun("The Direct Hit"),
		237: gun("Rocket Jumper", { k: "reskin" }),
		500: hat("Bone Dome", { e: "halloween", h: "halloween", r: ["hat"] }),
		600: hat("Angry Shades", { c: 3, d: 1, r: ["glasses"], y: 1 }),
		700: hat("First Place", { r: ["medal"] }),
		701: hat("Second Place", { r: ["medal"] }),
	},
	stock: { primary: 18 },
	v: 1,
};
const HATS = poolFor(SOLDIER, "cosmetic1");
const GUNS = poolFor(SOLDIER, "primary");
const NO_MARKS: PickMarks = { favourites: [], recent: [] };
const NOBODY = new Map<number, number>();

const names = (items: readonly PoolItem[]) => items.map(({ entry }) => entry.n);
const on = (change: Partial<PoolFilters>): PoolFilters => ({
	...NO_FILTERS,
	...change,
});
const left = (
	pool: readonly PoolItem[],
	change: Partial<PoolFilters>,
	marks = NO_MARKS
) => names(filterPool(pool, on(change), marks));

describe("filters", () => {
	test("medals stay out until they are asked for", () => {
		const hats = ["Prussian Pickelhaube", "Bone Dome", "Angry Shades"];
		expect(left(HATS, {})).toEqual(hats);
		expect(left(HATS, { origin: "medal" })).toEqual([
			"First Place",
			"Second Place",
		]);
		expect(poolSize(HATS, NO_FILTERS)).toBe(3);
		expect(poolSize(HATS, on({ origin: "medal" }))).toBe(5);
	});

	test("a search says how many medals it found and left out", () => {
		const found = searchPool(HATS, "place");
		expect(hiddenMedals(found, NO_FILTERS, NO_MARKS)).toBe(2);
		expect(hiddenMedals(found, on({ origin: "medal" }), NO_MARKS)).toBe(0);
		expect(hiddenMedals(found, on({ paint: true }), NO_MARKS)).toBe(0);
	});

	test("each keeps the items it names", () => {
		expect(left(HATS, { paint: true })).toEqual(["Prussian Pickelhaube"]);
		expect(left(HATS, { styles: true })).toEqual(["Angry Shades"]);
		expect(left(HATS, { origin: "crate" })).toEqual(["Angry Shades"]);
		expect(left(HATS, { origin: "halloween" })).toEqual(["Bone Dome"]);
		expect(left(HATS, { origin: "holiday" })).toEqual(["Bone Dome"]);
		expect(left(HATS, { part: "face" })).toEqual(["Angry Shades"]);
		expect(left(HATS, { classes: "own" })).toEqual(["Prussian Pickelhaube"]);
		expect(left(HATS, { classes: "some" })).toEqual(["Angry Shades"]);
		expect(left(HATS, { classes: "all" })).toEqual(["Bone Dome"]);
		expect(left(GUNS, { kind: "unlock" })).toEqual(["The Direct Hit"]);
		expect(left(GUNS, { kind: "reskin" })).toEqual(["Rocket Jumper"]);
		expect(left(GUNS, { australium: true })).toEqual([
			"Australium Rocket Launcher",
		]);
	});

	test("a taunt is TF2's or Titan's", () => {
		const taunt = (n: string) => ({ i: n, n, s: "taunt" });
		const items = {
			1118: taunt("Conga"),
			[titanTauntDefindex("floss") ?? 0]: taunt("Taunt: Floss"),
		};
		const taunts = poolFor({ ...SOLDIER, items }, "taunt2");
		expect(left(taunts, { kind: "tf2" })).toEqual(["Conga"]);
		expect(left(taunts, { kind: "titan" })).toEqual(["Taunt: Floss"]);
	});

	test("two at once keep what passes both", () => {
		expect(left(HATS, { classes: "own", part: "head" })).toEqual([
			"Prussian Pickelhaube",
		]);
		expect(left(HATS, { classes: "own", part: "face" })).toEqual([]);
	});

	test("favourites and recent picks, a medal and an Australium too", () => {
		const marks = { favourites: ["700", "50"], recent: ["18-gold"] };
		expect(left(HATS, { favourites: true }, marks)).toEqual([
			"Prussian Pickelhaube",
			"First Place",
		]);
		expect(left(GUNS, { recent: true }, marks)).toEqual([
			"Australium Rocket Launcher",
		]);
	});
});

describe("what can be chosen", () => {
	const offer = (pool: readonly PoolItem[], filters = NO_FILTERS) =>
		offerOf(pool, pool, filters, NO_MARKS);

	test("only what this slot has, with how many", () => {
		const { menus, switches } = offer(HATS);
		expect(menus.kind).toEqual([]);
		expect(menus.origin).toEqual([
			{ count: 1, value: "halloween" },
			{ count: 1, value: "crate" },
			{ count: 1, value: "holiday" },
			{ count: 2, value: "medal" },
		]);
		expect(switches).toEqual(["paint", "styles"]);
	});

	test("nothing that every item has: all guns here are the Soldier's", () => {
		const { menus, switches } = offer(GUNS);
		expect(menus.classes).toEqual([]);
		expect(menus.kind.map(({ value }) => value)).toEqual([
			"stock",
			"unlock",
			"reskin",
		]);
		expect(switches).toEqual(["festive", "australium"]);
	});

	test("nothing that would empty the list, but always the way back", () => {
		const own = offer(HATS, on({ classes: "own" }));
		expect(own.switches).toEqual(["paint"]);
		expect(own.menus.part).toEqual([{ count: 1, value: "head" }]);
		expect(offer(HATS, on({ paint: true })).switches).toContain("paint");
	});

	test("a choice left on in another slot does not empty this one", () => {
		const chosen = on({ festive: true, kind: "stock", paint: true });
		expect(usableFilters(HATS, chosen, NO_MARKS)).toEqual(on({ paint: true }));
		expect(usableFilters(GUNS, chosen, NO_MARKS)).toEqual(
			on({ festive: true, kind: "stock" })
		);
	});
});

describe("sort", () => {
	const sorted = (
		slot: SlotId,
		order: ItemOrder,
		worn: ReadonlyMap<number, number> = NOBODY
	) => names(sortPool(poolFor(SOLDIER, slot), order, worn));

	test("weapons begin with stock, hats with the newest", () => {
		expect(sorted("primary", firstOrder("weapon"))).toEqual([
			"Rocket Launcher",
			"Australium Rocket Launcher",
			"The Direct Hit",
			"Rocket Jumper",
		]);
		expect(sorted("cosmetic1", firstOrder("cosmetic"))[0]).toBe("Second Place");
	});

	test("an Australium stays after its weapon, newest first too", () => {
		expect(sorted("primary", "newest")).toEqual([
			"Rocket Jumper",
			"The Direct Hit",
			"Rocket Launcher",
			"Australium Rocket Launcher",
		]);
	});

	test("by name, without The", () => {
		const az = [
			"Australium Rocket Launcher",
			"The Direct Hit",
			"Rocket Jumper",
			"Rocket Launcher",
		];
		expect(sorted("primary", "az")).toEqual(az);
		expect(sorted("primary", "za")).toEqual(az.toReversed());
	});

	test("most worn first, the rest newest first", () => {
		const worn = new Map([
			[50, 4],
			[600, 9],
		]);
		expect(sorted("cosmetic1", "worn", worn)).toEqual([
			"Angry Shades",
			"Prussian Pickelhaube",
			"Second Place",
			"First Place",
			"Bone Dome",
		]);
	});
});

describe("what this browser remembers", () => {
	test("a pick goes first and stands once", () => {
		const twice = ["18", "50", "18"].reduce(withRecent, NO_MARKS);
		expect(twice.recent).toEqual(["18", "50"]);
	});

	test("a favourite goes on and off", () => {
		const key = itemKey({ australium: true, defindex: 18 });
		const marked = withFavourite(NO_MARKS, key, true);
		expect(marked.favourites).toEqual(["18-gold"]);
		expect(withFavourite(marked, key, false)).toEqual(NO_MARKS);
	});

	test("anything else stored counts as nothing", () => {
		for (const raw of [null, "", "{", "7", '{"recent":"18"}']) {
			expect(parseMarks(raw)).toEqual(NO_MARKS);
		}
		expect(parseMarks('{"favourites":["18",7]}').favourites).toEqual(["18"]);
	});

	test("each kind of slot keeps a list of its own", () => {
		expect(new Set(Object.values(POOL_LISTS)).size).toBe(3);
	});
});
