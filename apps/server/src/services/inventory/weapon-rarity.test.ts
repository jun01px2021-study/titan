// The rarity of a custom weapon (#1656), and that the game's table
// (include/titan/weapon-rarity.inc) is the site's. The same weapons are in
// tests/test-titan-weapon-rarity.sp.
//
// Run: bun test src/services/inventory/weapon-rarity.test.ts
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { type ItemQuality, QUALITY_RGB } from "@hype/contracts/items";

import {
	WEAPON_RARITY_SCORES,
	WEAPON_STAT_WEIGHTS,
	weaponRarity,
	weaponScore,
} from "./weapon-rarity";

const INCLUDE = join(
	import.meta.dir,
	"../../../../..",
	"game/tf/addons/sourcemod/scripting/include/titan/weapon-rarity.inc"
);

const STAT_ROW_RE = /\{ (\d+), TITAN_SCORE_([A-Z]+), (-?\d+) \}/gu;
const SCORE_RE =
	/#define TITAN_SCORE_(UNCOMMON|RARE|EPIC|LEGENDARY)\s+([\d.]+)/gu;
const NAMES_RE = /names\[\]\[\] = \{ (.+) \};/u;
const COLORS_RE = /colors\[\] = \{ (.+) \};/u;
const NUMBERS_RE = /\d+/gu;

const stats = (values: Record<number, number>) =>
	Object.entries(values).map(([id, value]) => ({ id: Number(id), value }));

const rarityOf = (values: Record<number, number>, source = "giant") =>
	weaponRarity({ attrs: stats(values), source });

describe("weaponRarity", () => {
	test("a normal weapon is Common, and its look counts nothing", () => {
		expect(rarityOf({})).toBe("Common");
		expect(weaponScore(stats({ 2014: 7, 2025: 3 }))).toBe(0);
	});

	test("strong weapons", () => {
		// "Giant Volley Soldier's Rocket Launcher"
		expect(
			rarityOf({ 6: 0.1, 103: 0.2, 181: 2, 318: 0.35, 411: 3, 440: 8 })
		).toBe("Legendary");
		// "Ninja Demo's Half-Zatoichi"
		expect(
			rarityOf({
				2: 2,
				6: 0.6,
				156: 1,
				204: 1,
				216: 520,
				220: 0,
				264: 0.66,
				362: 1,
			})
		).toBe("Epic");
		expect(rarityOf({ 2: 2 })).toBe("Rare");
		expect(rarityOf({ 2: 1.5 })).toBe("Uncommon");
	});

	test("weak and mixed weapons", () => {
		expect(rarityOf({ 1: 0.5, 5: 2 })).toBe("Common");
		expect(weaponScore(stats({ 1: 0.5, 5: 2 }))).toBe(-20);
		// "Giant Charged Soldier's Rocket Launcher": reloads fast, fires slowly.
		expect(rarityOf({ 6: 2, 103: 0.5, 318: 0.2 })).toBe("Common");
		// "Somewhat Smarter Black Box's Rocket Launcher": weak shots, but no wait.
		expect(
			rarityOf({
				2: 0.45,
				6: 0.001,
				16: 1000,
				99: 1.25,
				318: 1.6,
				411: 4,
				440: 0,
			})
		).toBe("Epic");
	});

	test("a Legend's weapon is Legendary whatever its stats", () => {
		expect(rarityOf({ 1: 0.1 }, "legend")).toBe("Legendary");
	});

	test("the tier goes before the stats, what the drop decided before both", () => {
		const weapon = { attrs: stats({ 2: 2 }), source: "legend" };
		expect(weaponRarity({ ...weapon, tier: "mythic" })).toBe("Mythic");
		expect(weaponRarity({ ...weapon, tier: "exotic" })).toBe("Exotic");
		expect(weaponRarity({ ...weapon, rarity: "Rare", tier: "base" })).toBe(
			"Rare"
		);
	});
});

describe("the game's table", () => {
	const source = readFileSync(INCLUDE, "utf8");

	test("has the same stats and weights", () => {
		const rows = [...source.matchAll(STAT_ROW_RE)].map((row) => [
			Number(row[1]),
			row[2]?.toLowerCase(),
			Number(row[3]),
		]);
		expect(rows).toEqual(WEAPON_STAT_WEIGHTS.map((row) => [...row]));
	});

	test("asks the same score for each rarity", () => {
		const scores = [...source.matchAll(SCORE_RE)].map((row) => [
			row[1],
			Number(row[2]),
		]);
		expect(Object.fromEntries(scores)).toEqual(
			Object.fromEntries(
				WEAPON_RARITY_SCORES.map(([rarity, least]) => [
					rarity.toUpperCase(),
					least,
				])
			)
		);
	});

	test("has the site's colors", () => {
		const names = NAMES_RE.exec(source)?.[1] ?? "";
		const colors = COLORS_RE.exec(source)?.[1] ?? "";
		const rarities = names.replaceAll('"', "").split(", ") as ItemQuality[];
		expect(rarities).toHaveLength(7);
		expect(colors.split(", ")).toEqual(
			rarities.map((rarity) => {
				const parts = QUALITY_RGB[rarity].match(NUMBERS_RE) ?? [];
				const hex = parts.map((n) => Number(n).toString(16).padStart(2, "0"));
				return `0x${hex.join("").toUpperCase()}`;
			})
		);
	});
});
