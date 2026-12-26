import { describe, expect, test } from "bun:test";
import { titanTauntDefindex } from "@hype/contracts/taunts";
import type { ClassCatalog } from "@hype/tf-stage";

import type { Kit } from "./loadout-kit";
import {
	type Dressed,
	randomNote,
	randomTaunt,
	randomViews,
	type SlotRandom,
	settled,
	settledSlot,
	shownKit,
	withNormal,
} from "./random-slots";

const FLOSS = titanTauntDefindex("floss") ?? 0;
const look = { i: "x", m: "x" };

const CATALOG: ClassCatalog = {
	class: "soldier",
	items: {
		"18": { ...look, n: "Rocket Launcher", s: "primary" },
		"127": { ...look, n: "Direct Hit", s: "primary" },
		"378": { ...look, n: "Team Captain", r: ["hat"], s: "cosmetic" },
		"501": { ...look, n: "Old Hat", r: ["hat"], s: "cosmetic" },
		"502": { ...look, n: "Gold Medal", r: ["medal"], s: "cosmetic" },
		"503": { ...look, n: "Shirt", r: ["shirt"], s: "cosmetic" },
		"1118": { n: "Conga", s: "taunt" },
		[FLOSS]: { n: "Floss", s: "taunt" },
	},
	stock: { primary: 18 },
	v: 1,
};

const ALL: SlotRandom = { from: "all", items: [] };
const own = (...items: SlotRandom["items"]): SlotRandom => ({
	from: "own",
	items,
});

describe("cosmetic slots with random ones among them", () => {
	const kit: Kit = { cosmetic2: { defindex: 378 } };

	test("an empty slot between two in use is closed", () => {
		expect(
			settled({ kit: { cosmetic3: { defindex: 378 } }, random: {} })
		).toEqual({ kit: { cosmetic1: { defindex: 378 } }, random: {} });
	});

	test("a random slot moves along with its normal item", () => {
		expect(settled({ kit, random: { cosmetic2: ALL } })).toEqual({
			kit: { cosmetic1: { defindex: 378 } },
			random: { cosmetic1: ALL },
		});
	});

	test("a random slot with no normal item goes after the items", () => {
		expect(settled({ kit, random: { cosmetic1: ALL } })).toEqual({
			kit: { cosmetic1: { defindex: 378 } },
			random: { cosmetic2: ALL },
		});
	});

	test("a slot is found again after the save", () => {
		const nothing: Dressed = { kit: {}, random: {} };
		expect(settledSlot(nothing, "cosmetic3")).toBe("cosmetic1");
		const one: Dressed = { kit, random: {} };
		expect(settledSlot(one, "cosmetic2")).toBe("cosmetic1");
		expect(settledSlot(one, "cosmetic3")).toBe("cosmetic2");
		expect(settledSlot(one, "taunt")).toBe("taunt");
		const two: Dressed = { kit, random: { cosmetic1: ALL } };
		expect(settledSlot(two, "cosmetic1")).toBe("cosmetic2");
	});
});

describe("what a random slot shows", () => {
	const views = (dressed: Dressed, rest = {}) =>
		randomViews({ catalog: CATALOG, dressed, ...rest });

	test("everything counts a weapon once, and leaves the medals out", () => {
		const random = { cosmetic1: ALL, primary: ALL };
		const { cosmetic1, primary } = views({ kit: {}, random });
		expect(primary).toEqual({ count: 2, now: undefined });
		expect(cosmetic1).toEqual({ count: 3, now: undefined });
	});

	test("a Titan taunt counts only when the player has it", () => {
		const dressed: Dressed = { kit: {}, random: { taunt3: ALL } };
		expect(views(dressed).taunt3?.count).toBe(1);
		const owned = new Map([[FLOSS, true]]);
		expect(views(dressed, { owned }).taunt3?.count).toBe(2);
	});

	test("their own selection counts what the class can wear there", () => {
		const picks = own({ defindex: 18 }, { defindex: 503 }, { defindex: 9 });
		const { primary } = views({ kit: {}, random: { primary: picks } });
		expect(primary).toEqual({ count: 1, now: undefined });
	});

	test("an empty selection says so", () => {
		const { primary } = views({ kit: {}, random: { primary: own() } });
		expect(primary).toMatchObject({ count: 0, problem: "empty" });
		expect(primary && randomNote(primary)).toBe("Nothing selected");
	});

	test("so does one with only hats that clash with a fixed hat", () => {
		const kit: Kit = { cosmetic1: { defindex: 378 } };
		const hats = own({ defindex: 501 });
		const { cosmetic2 } = views({ kit, random: { cosmetic2: hats } });
		expect(cosmetic2).toMatchObject({ count: 1, problem: "nothing-fits" });
		expect(cosmetic2 && randomNote(cosmetic2)).toBe("Nothing selected fits");
		const mixed = own({ defindex: 501 }, { defindex: 503 });
		expect(
			views({ kit, random: { cosmetic2: mixed } }).cosmetic2
		).not.toHaveProperty("problem");
	});

	test("no number while the item list loads", () => {
		const [view] = Object.values(
			randomViews({
				catalog: null,
				dressed: { kit: {}, random: { primary: ALL } },
			})
		);
		expect(view?.count).toBeUndefined();
		expect(view && randomNote(view)).toBe("Random");
	});

	test("the item worn now has the look the player gave it", () => {
		const direct = { defindex: 127, killstreak: 1 };
		const dressed: Dressed = {
			kit: { primary: { defindex: 18, paint: 1 } },
			random: { primary: own(direct) },
		};
		const now = (defindex: number) =>
			views(dressed, { now: [{ defindex, slot: "primary" }] }).primary?.now;
		expect(now(127)).toEqual(direct);
		expect(now(18)).toEqual({ defindex: 18, paint: 1 });
		expect(now(205)).toEqual({ defindex: 205 });
	});

	test("each taunt slot has its own item", () => {
		const dressed: Dressed = { kit: {}, random: { taunt: ALL, taunt3: ALL } };
		const now = [{ defindex: 1118, place: 3, slot: "taunt" }];
		const { taunt, taunt3 } = views(dressed, { now });
		expect(taunt?.now).toBeUndefined();
		expect(taunt3?.now).toEqual({ defindex: 1118 });
		expect(randomTaunt(dressed.random)).toBe(true);
		expect(randomTaunt({ primary: ALL })).toBe(false);
	});
});

describe("the kit beside its random slots", () => {
	const kit: Kit = { melee: { defindex: 6 }, primary: { defindex: 18 } };
	const now = { defindex: 127 };

	test("looks like the last spawn, or like the normal item", () => {
		expect(shownKit(kit, { primary: { count: 2, now } })).toEqual({
			...kit,
			primary: now,
		});
		expect(
			shownKit(kit, { primary: { count: 0, now, problem: "empty" } })
		).toEqual(kit);
	});

	test("a new set of items leaves the normal item alone", () => {
		const next: Kit = { melee: { defindex: 264 }, primary: { defindex: 205 } };
		expect(withNormal(next, kit, { primary: ALL })).toEqual({
			melee: { defindex: 264 },
			primary: { defindex: 18 },
		});
	});

	test("the normal item goes when the set has it in another slot", () => {
		const hats: Kit = { cosmetic1: { defindex: 378 } };
		const next: Kit = { cosmetic2: { defindex: 378 } };
		expect(withNormal(next, hats, { cosmetic1: ALL })).toEqual(next);
	});
});
