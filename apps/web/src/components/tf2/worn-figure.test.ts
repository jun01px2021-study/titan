/// <reference types="bun" />
// Which TF2 items Inspect can show on their class, and what it draws (#2037).
import { describe, expect, test } from "bun:test";
import type { CatalogEntry, ClassCatalog } from "@hype/tf-stage";

import { figureSpec, onHead, tauntSpec } from "./figure-spec";
import type { KitItem } from "./loadout-kit";
import { type WornFigure, wornFigure } from "./worn-figure";

const ITEMS: Record<string, CatalogEntry> = {
	"6": { i: "shovel", m: "shovel", n: "Shovel", s: "melee" },
	"18": { i: "rocket", m: "rocket", n: "Rocket Launcher", s: "primary" },
	"30": { i: "watch", m: "watch", n: "Invis Watch", s: "pda2" },
	"378": {
		i: "team_captain",
		m: "captain",
		n: "Team Captain",
		r: ["hat"],
		s: "cosmetic",
	},
	"379": { n: "Unfinished Hat", s: "cosmetic" },
	"380": { b: { hat: 1 }, n: "Dome Shine", s: "cosmetic" },
	"381": { m: "boots", n: "Boots", r: ["feet"], s: "cosmetic" },
	"999": { m: "new", n: "Newest Hat", nm: 1, s: "cosmetic" },
	"1118": { n: "Conga", s: "taunt" },
	"1119": { n: "Taunt with a prop", np: 1, s: "taunt" },
};
const CATALOG: ClassCatalog = {
	class: "soldier",
	items: ITEMS,
	stock: { melee: 6, primary: 18 },
	v: 1,
};

const PAINT = 0xb8_38_3b;
const HAT: KitItem = { defindex: 378, paint: PAINT, unusual: 13 };

function figure(pick: KitItem): WornFigure {
	const found = wornFigure(CATALOG, pick, "blu");
	if (!found) {
		throw new Error(`${pick.defindex} has no figure`);
	}
	return found;
}

describe("which TF2 items have a figure", () => {
	const shown: readonly [string, KitItem][] = [
		["a weapon", { defindex: 18 }],
		["a killstreak weapon", { defindex: 18, killstreak: 3, sheen: 7 }],
		["a painted Unusual hat", HAT],
		["a cosmetic that only changes the body", { defindex: 380 }],
		["a taunt", { defindex: 1118 }],
	];
	for (const [what, pick] of shown) {
		test(`${what} has one, as this copy is`, () => {
			expect(figure(pick)).toMatchObject({
				cls: "soldier",
				pick,
				team: "blu",
			});
		});
	}

	const flat: readonly [string, KitItem][] = [
		["a weapon with a skin", { defindex: 18, skin: 0 }],
		["a Festive weapon", { defindex: 18, festive: true }],
		["a watch", { defindex: 30 }],
		["an item without a model", { defindex: 379 }],
		["an item whose model is not converted yet", { defindex: 999 }],
		["a taunt with a prop", { defindex: 1119 }],
		["an item the class does not have", { defindex: 1 }],
	];
	for (const [what, pick] of flat) {
		test(`${what} has none`, () => {
			expect(wornFigure(CATALOG, pick)).toBeUndefined();
		});
	}

	test("there is none before the item list is read", () => {
		expect(wornFigure(null, HAT)).toBeUndefined();
	});
});

describe("what the viewer draws", () => {
	test("a hat with its paint and effect, on its team", () => {
		const spec = figureSpec(CATALOG, figure(HAT));
		expect(spec).toMatchObject({ cls: "soldier", team: "blu", unusual: 13 });
		const models = JSON.stringify(spec.items);
		expect(models).toContain("captain");
		expect(models).toContain(String(PAINT));
	});

	test("a hat with the melee weapon in hand, clear of the head", () => {
		expect(figureSpec(CATALOG, figure(HAT)).pose).toBe("melee");
	});

	test("a weapon in the merc's hands", () => {
		const spec = figureSpec(CATALOG, figure({ defindex: 18 }));
		expect(spec.pose).toBe("primary");
		expect(JSON.stringify(spec.items)).toContain("rocket");
	});

	test("a taunt played by its clip, with its effect", () => {
		const taunt = figure({ defindex: 1118, unusual: 3002 });
		expect(tauntSpec(taunt, "conga")).toMatchObject({
			act: { clip: "conga", taunt: true },
			unusual: 3002,
		});
	});

	test("only an item on the head is looked at from close by", () => {
		expect(onHead(CATALOG, figure(HAT))).toBe(true);
		expect(onHead(CATALOG, figure({ defindex: 381 }))).toBe(false);
		expect(onHead(CATALOG, figure({ defindex: 18 }))).toBe(false);
	});
});
