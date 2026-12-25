/// <reference types="bun" />
// What the player of the loadout page holds and wears (#1642, #1726).
import { describe, expect, test } from "bun:test";
import type { EquippedItem } from "@hype/contracts/tf2-steam";
import type { ClassCatalog } from "@hype/tf-stage";

import { backblingWorn } from "@/lib/backbling-worn";

import {
	hasWeaponModel,
	type MercWeapons,
	ownCosmetics,
	weaponMercSpec,
} from "./weapon-merc-spec";

const SCOUT: ClassCatalog = {
	class: "scout",
	items: {
		0: { m: "bat", n: "Bat", s: "melee" },
		13: { l: "lights", m: "scattergun", n: "Scattergun", s: "primary" },
		23: { m: "pistol", n: "Pistol", s: "secondary" },
		45: { a: "item2", m: "double_barrel", n: "Force-a-Nature", s: "primary" },
		111: { m: "scout_hat", n: "Hat", r: ["hat"], s: "cosmetic" },
		112: { m: "cap", n: "Cap", r: ["hat"], s: "cosmetic" },
		113: { m: "shoes", n: "Shoes", r: ["feet"], s: "cosmetic" },
		999: { m: "new_gun", n: "New Gun", nm: 1, s: "primary" },
	},
	stock: { melee: 0, primary: 13, secondary: 23 },
	v: 1,
};
const SPY: ClassCatalog = {
	class: "spy",
	items: {
		4: { m: "knife", n: "Knife", s: "melee" },
		24: { m: "revolver", n: "Revolver", s: "secondary" },
		735: { m: "sapper", n: "Sapper", s: "building" },
	},
	stock: { melee: 4, secondary: 24 },
	v: 1,
};

const OWN: EquippedItem[] = [
	{
		defindex: 45,
		name: "Force-a-Nature",
		position: "primary",
		quality: 6,
		slot: "primary",
	},
	{
		defindex: 111,
		name: "Hat",
		position: "head",
		quality: 5,
		slot: "cosmetic",
		unusual: 13,
	},
];

const scout = (weapons: Partial<MercWeapons>) =>
	weaponMercSpec(SCOUT, {
		cls: "scout",
		items: OWN,
		kept: {},
		slot: 0,
		...weapons,
	});
/** The model in their hands. */
const held = ({ items = [] }: ReturnType<typeof scout>) =>
	items.flatMap((item) =>
		typeof item === "object" && item.held ? [item.model] : []
	);

describe("the player of the loadout page", () => {
	test("holds their own weapon in its own pose, in their own look", () => {
		const spec = scout({});
		expect(held(spec)).toEqual(["double_barrel"]);
		expect(spec.pose).toBe("item2");
		expect(spec.unusual).toBe(13);
		expect(spec.items).toContainEqual(
			expect.objectContaining({ model: "scout_hat" })
		);
	});

	test("holds the kept weapon in its place", () => {
		const spec = scout({ kept: { 0: 13 } });
		expect(held(spec)).toEqual(["scattergun"]);
		expect(spec.pose).toBe("primary");
	});

	test("holds the picked weapon, after a kept one", () => {
		const kit = { primary: { defindex: 13 } };
		expect(held(scout({ kit }))).toEqual(["scattergun"]);
		expect(held(scout({ kept: { 0: 45 }, kit }))).toEqual(["double_barrel"]);
	});

	test("a picked Australium is gold in their hands", () => {
		const kit = { primary: { australium: true, defindex: 13 } };
		expect(scout({ kit }).items).toContainEqual(
			expect.objectContaining({ gold: true, model: "scattergun" })
		);
	});

	test("a picked Festive weapon has its lights on in their hands", () => {
		const kit = { primary: { defindex: 13, festive: true } };
		expect(held(scout({ kit }))).toEqual(["scattergun", "lights"]);
	});

	test("a picked skin is on the weapon in their hands", () => {
		const kit = { primary: { defindex: 13, skin: 290, wear: 2 } } as const;
		expect(scout({ kit }).items).toContainEqual(
			expect.objectContaining({
				model: "scattergun",
				skin: { kit: 290, weapon: 13, wear: 2 },
			})
		);
	});

	test("a picked killstreak shows on the weapon in their hands", () => {
		const look = { killstreaker: 2003, sheen: 4 };
		const kit = { primary: { defindex: 13, killstreak: 3, ...look } };
		expect(scout({ kit }).items).toContainEqual(
			expect.objectContaining({ killstreak: look, model: "scattergun" })
		);
	});

	test("wears the picked hat and its effect, not the own one under it", () => {
		const kit = { cosmetic1: { defindex: 112, unusual: 9 } };
		const spec = scout({ kit });
		expect(spec.unusual).toBe(9);
		expect(JSON.stringify(spec.items)).toContain('"cap"');
		expect(JSON.stringify(spec.items)).not.toContain('"scout_hat"');
	});

	test("keeps the own cosmetics that fit next to the picked ones", () => {
		const names = (...of: Parameters<typeof ownCosmetics>) =>
			ownCosmetics(...of).map(({ name }) => name);
		const shoes = { cosmetic1: { defindex: 113 } };
		expect(names(SCOUT, OWN)).toEqual(["Hat"]);
		expect(names(null, OWN)).toEqual(["Hat"]);
		expect(names(SCOUT, OWN, shoes)).toEqual(["Hat"]);
		expect(names(SCOUT, OWN, { cosmetic1: { defindex: 112 } })).toEqual([]);
		// Not known while the item list loads.
		expect(names(null, OWN, shoes)).toEqual([]);
	});

	test("holds the weapon of the chosen slot, stock when none is known", () => {
		expect(held(scout({ slot: 1 }))).toEqual(["pistol"]);
		expect(held(scout({ slot: 2 }))).toEqual(["bat"]);
		expect(scout({ slot: 2 }).pose).toBe("melee");
	});

	test("holds the stock weapon when the kept one has no 3D model", () => {
		expect(held(scout({ kept: { 0: 999 } }))).toEqual(["scattergun"]);
		expect(held(scout({ kept: { 0: 123_456 } }))).toEqual(["scattergun"]);
	});

	test("an Exotic makes them its robot, without their cosmetics", () => {
		const body = { giant: true, scale: 1.75 };
		const spec = scout({ body, kept: { 0: 13 } });
		expect(spec.robot).toEqual(body);
		expect(held(spec)).toEqual(["scattergun"]);
		expect(spec.unusual).toBeUndefined();
		expect(spec.items).not.toContainEqual(
			expect.objectContaining({ model: "scout_hat" })
		);
		expect(scout({ body: null }).robot).toBeUndefined();
	});

	test("stands in RED unless another team is asked for", () => {
		expect(scout({}).team ?? "red").toBe("red");
		expect(scout({ team: "blu" }).team).toBe("blu");
	});

	test("wears the Backbling on their back, a robot none", () => {
		const back = backblingWorn("lantern", "scout", null) ?? undefined;
		expect(back?.url).toContain("lantern001_off");
		expect(scout({ back }).back).toEqual(back);
		expect(scout({}).back).toBeUndefined();
		const body = { giant: true, scale: 1.75 };
		expect(scout({ back, body }).back).toBeUndefined();
	});

	test("knows which kept weapons have a 3D model in their slot", () => {
		expect(hasWeaponModel(SCOUT, "scout", 0, 45)).toBe(true);
		expect(hasWeaponModel(SCOUT, "scout", 1, 45)).toBe(false);
		expect(hasWeaponModel(SCOUT, "scout", 0, 999)).toBe(false);
		expect(hasWeaponModel(SCOUT, "scout", 0, 123_456)).toBe(false);
		expect(hasWeaponModel(SPY, "spy", 0, 24)).toBe(true);
	});

	test("the Spy's slots are his revolver, sapper and knife", () => {
		const spy = (slot: number) =>
			held(weaponMercSpec(SPY, { cls: "spy", items: [], kept: {}, slot }));
		expect([spy(0), spy(1), spy(2)]).toEqual([
			["revolver"],
			["sapper"],
			["knife"],
		]);
	});
});
