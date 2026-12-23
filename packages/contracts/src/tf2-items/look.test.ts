import { describe, expect, test } from "bun:test";

import {
	effectsOf,
	effectsOfKind,
	type LookItem,
	onlyOnTitan,
	sameWeapon,
	skinProblems,
	skinsOf,
	wearsOf,
	withSkin,
} from "./look";
import type { SkinsFile, UnusualsFile } from "./skin";

const SKINS: SkinsFile = {
	legacy: { "15002": { skin: 7, weapon: 200 } },
	skins: {
		"3": {
			grade: "elite",
			name: "Night Owl",
			picture: null,
			warPaint: 17_003,
			weapons: [200, 205],
			wears: [1, 2],
		},
		"7": {
			grade: null,
			name: "Backcountry Blaster",
			picture: "own",
			pictures: { "200": "on-scattergun" },
			weapons: [200],
			wears: [2, 3, 4, 5],
		},
	},
	v: 1,
};
const UNUSUALS: UnusualsFile = {
	hat: { "13": "Burning Flames", "17": "Sunbeams" },
	taunt: { "3001": "Showstopper" },
	v: 1,
	weapon: { "701": "Hot", "704": "Energy Orb" },
};

const weapon = (defindex: number): LookItem => ({ defindex, kind: "weapon" });

describe("skins of an item", () => {
	test("a stock weapon and its copy have the same skins, by name", () => {
		expect(sameWeapon(13)).toEqual([13, 200]);
		expect(sameWeapon(45)).toEqual([45]);
		for (const defindex of [13, 200]) {
			expect(skinsOf(SKINS, weapon(defindex)).map((s) => s.name)).toEqual([
				"Backcountry Blaster",
				"Night Owl",
			]);
		}
		expect(skinsOf(SKINS, weapon(18)).map((s) => s.id)).toEqual([3]);
	});

	test("the picture on this weapon comes before the skin's own", () => {
		expect(skinsOf(SKINS, weapon(13)).map((s) => s.picture)).toEqual([
			"on-scattergun",
			null,
		]);
	});

	test("an old skinned weapon has the skins of its normal weapon", () => {
		expect(skinsOf(SKINS, weapon(15_002))).toHaveLength(2);
	});

	test("a war paint has its own skin, a hat and a taunt none", () => {
		expect(
			skinsOf(SKINS, { defindex: 17_003, kind: "warpaint" }).map((s) => s.id)
		).toEqual([3]);
		expect(skinsOf(SKINS, { defindex: 200, kind: "cosmetic" })).toEqual([]);
		expect(skinsOf(SKINS, { defindex: 200, kind: "taunt" })).toEqual([]);
	});
});

describe("wears", () => {
	const skins = skinsOf(SKINS, weapon(200));

	test("those of the picked skin, or of all while none is picked", () => {
		expect(wearsOf(skins, 3)).toEqual([1, 2]);
		expect(wearsOf(skins, undefined)).toEqual([1, 2, 3, 4, 5]);
		expect(wearsOf(skins, 99)).toEqual([]);
	});

	test("a new skin keeps a wear it comes in and drops one it lacks", () => {
		expect(withSkin({ effect: 701, skin: 7, wear: 2 }, 3, skins)).toEqual({
			effect: 701,
			skin: 3,
			wear: 2,
		});
		expect(withSkin({ skin: 7, wear: 5 }, 3, skins)).toEqual({ skin: 3 });
		expect(withSkin({ skin: 7, wear: 5 }, undefined, skins)).toEqual({
			wear: 5,
		});
	});
});

describe("effects of an item", () => {
	const effects = (item: LookItem) =>
		effectsOf(UNUSUALS, item, skinsOf(SKINS, item)).map((e) => e.name);

	test("each kind has only its own, by name", () => {
		expect(effects(weapon(13))).toEqual(["Energy Orb", "Hot"]);
		expect(effects({ defindex: 378, kind: "cosmetic" })).toEqual([
			"Burning Flames",
			"Sunbeams",
		]);
		expect(effects({ defindex: 167, kind: "taunt" })).toEqual(["Showstopper"]);
	});

	test("a weapon with no skins has no effects", () => {
		expect(effects(weapon(45))).toEqual([]);
	});
});

describe("skin problems", () => {
	const skins = skinsOf(SKINS, weapon(13));

	test("a skin and wear the weapon has are fine, and so is none", () => {
		expect(skinProblems({ skin: 3, wear: 1 }, skins)).toEqual([]);
		expect(skinProblems({ skin: 3 }, skins)).toEqual([]);
		expect(skinProblems({}, skins)).toEqual([]);
	});

	test("names the field that is wrong", () => {
		expect(skinProblems({ skin: 99 }, skins)[0]?.field).toBe("skin");
		expect(skinProblems({ wear: 1 }, skins)[0]?.field).toBe("wear");
		expect(skinProblems({ skin: 3, wear: 5 }, skins)).toEqual([
			{ field: "wear", message: "Night Owl doesn't come in Battle Scarred" },
		]);
	});
});

describe("effects only Titan's servers show", () => {
	test("every kind has all of its own", () => {
		expect(effectsOfKind(UNUSUALS, "weapon").map((e) => e.id)).toEqual([
			704, 701,
		]);
		expect(effectsOfKind(UNUSUALS, "taunt").map((e) => e.id)).toEqual([3001]);
	});

	test("a weapon without a skin and a cosmetic that is no hat", () => {
		expect(onlyOnTitan("weapon", { effect: 701 })).toBe(true);
		expect(onlyOnTitan("weapon", { effect: 701, skin: 3 })).toBe(false);
		expect(onlyOnTitan("cosmetic", { effect: 13 }, ["shirt"])).toBe(true);
		expect(onlyOnTitan("cosmetic", { effect: 13 }, ["whole_head"])).toBe(false);
		expect(onlyOnTitan("cosmetic", { effect: 13 })).toBe(false);
		expect(onlyOnTitan("taunt", { effect: 3001 })).toBe(false);
		expect(onlyOnTitan("weapon", {})).toBe(false);
	});
});
