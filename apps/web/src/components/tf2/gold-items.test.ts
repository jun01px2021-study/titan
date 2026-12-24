/// <reference types="bun" />
// The Australium weapons in the backpack (#1883).
import { describe, expect, test } from "bun:test";
import { ALWAYS_GOLD } from "@hype/contracts/tf2-items/gold";
import {
	type ClassCatalog,
	ALWAYS_GOLD as STAGE_ALWAYS_GOLD,
} from "@hype/tf-stage";

import { kitEntry, sameItem } from "./gold-items";
import { type PoolItem, poolFor, searchPool } from "./loadout-pool";

const SOLDIER: ClassCatalog = {
	class: "soldier",
	items: {
		18: { i: "rl", m: "rocket_launcher", n: "Rocket Launcher", s: "primary" },
		127: { i: "dh", m: "direct_hit", n: "The Direct Hit", s: "primary" },
		205: { i: "rl", m: "rocket_launcher", n: "Rocket Launcher", s: "primary" },
		228: { i: "bb", m: "black_box", n: "The Black Box", s: "primary" },
		1071: { i: "pan", m: "pan", n: "Golden Frying Pan", s: "melee" },
	},
	stock: { primary: 18 },
	v: 1,
};
const names = (pool: readonly PoolItem[]) => pool.map(({ entry }) => entry.n);

describe("Australium weapons", () => {
	const primaries = poolFor(SOLDIER, "primary");

	test("each stands after its weapon, once", () => {
		expect(names(primaries)).toEqual([
			"Rocket Launcher",
			"Australium Rocket Launcher",
			"The Direct Hit",
			"The Black Box",
			"Australium Black Box",
		]);
		expect(primaries[1]).toMatchObject({
			australium: true,
			defindex: 18,
			entry: { i: "backpack/weapons/w_models/w_rocketlauncher_gold" },
		});
	});

	test("a search for Australium or gold finds them all", () => {
		const gold = ["Australium Rocket Launcher", "Australium Black Box"];
		expect(names(searchPool(primaries, "Australium"))).toEqual(gold);
		expect(names(searchPool(primaries, "gold"))).toEqual(gold);
		const melee = poolFor(SOLDIER, "melee");
		expect(names(searchPool(melee, "australium"))).toEqual([
			"Golden Frying Pan",
		]);
	});

	test("a weapon and its Australium are two items, its twin's gold is one", () => {
		const gold = { australium: true, defindex: 18 };
		expect(sameItem(gold, { defindex: 18 })).toBe(false);
		expect(sameItem(gold, { australium: true, defindex: 205 })).toBe(true);
		expect(sameItem(gold, { australium: true, defindex: 228 })).toBe(false);
	});

	test("a weapon TF2 never made in gold stays itself", () => {
		const pick = { australium: true, defindex: 127 };
		expect(kitEntry(SOLDIER, pick)?.n).toBe("The Direct Hit");
		expect(sameItem(pick, { defindex: 127 })).toBe(true);
	});

	test("the 3D stage and the item rules agree on what is always gold", () => {
		expect([...STAGE_ALWAYS_GOLD]).toEqual([...ALWAYS_GOLD]);
	});
});
