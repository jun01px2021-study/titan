import { describe, expect, test } from "bun:test";

import { creationNameSchema } from "./common";
import { type Loadout, loadoutContract } from "./loadout";
import {
	findLoadoutItemProblems,
	KILLSTREAKERS,
	killstreakFor,
	type LoadoutItem,
	loadoutItemSchema,
} from "./loadout-item";
import { LOADOUT_SPELLS, spellProblem, spellsFor } from "./spells";

/** Stock Scout weapons: a loadout every rule here accepts. */
const STOCK_SCOUT_PAYLOAD: Loadout["Payload"] = {
	class: "scout",
	held: "primary",
	items: [
		{ defindex: 13, slot: "primary" },
		{ defindex: 23, slot: "secondary" },
		{ defindex: 0, slot: "melee" },
	],
	schemaVersion: 1,
};

const LINK_CODE = /^[a-z0-9]$/;

describe("findLoadoutItemProblems", () => {
	test("a stock loadout has no problems", () => {
		expect(findLoadoutItemProblems(STOCK_SCOUT_PAYLOAD.items)).toEqual([]);
	});

	test("one item per weapon slot, three cosmetics, each item once", () => {
		expect(
			findLoadoutItemProblems([
				{ defindex: 13, slot: "primary" },
				{ defindex: 45, slot: "primary" },
				{ defindex: 1, slot: "cosmetic" },
				{ defindex: 2, slot: "cosmetic" },
				{ defindex: 3, slot: "cosmetic" },
				{ defindex: 4, slot: "cosmetic" },
				{ defindex: 4, slot: "cosmetic" },
			]).map((problem) => problem.index)
		).toEqual([1, 5, 6, 6]);
	});

	test("eight taunts beside the three cosmetics, one in each numbered slot", () => {
		const items: Loadout["Payload"]["items"] = [
			...STOCK_SCOUT_PAYLOAD.items,
			{ defindex: 1, slot: "cosmetic" },
			{ defindex: 2, slot: "cosmetic" },
			{ defindex: 3, slot: "cosmetic", unusual: 13 },
			{ defindex: 1118, slot: "taunt", unusual: 3001 },
			...[2, 3, 4, 5, 6, 7, 8].map((place) => ({
				defindex: 1118 + place,
				place,
				slot: "taunt" as const,
			})),
		];
		expect(
			loadoutContract.createInput.safeParse({
				name: "Full",
				payload: { ...STOCK_SCOUT_PAYLOAD, items },
			}).success
		).toBe(true);
		expect(
			findLoadoutItemProblems([
				...items,
				{ defindex: 1200, slot: "taunt" },
				{ defindex: 1201, place: 3, slot: "taunt" },
			])
		).toEqual([
			{ index: 14, message: "The taunt 1 slot is taken" },
			{ index: 15, message: "The taunt 3 slot is taken" },
		]);
	});

	test("a slot number is 2 to 8 and only for taunts; none is slot 1", () => {
		const read = (place: number) =>
			loadoutItemSchema.safeParse({ defindex: 167, place, slot: "taunt" })
				.success;
		expect([0, 1, 2, 8, 9, 2.5].map(read)).toEqual([
			false,
			false,
			true,
			true,
			false,
			false,
		]);
		expect(
			findLoadoutItemProblems([{ defindex: 13, place: 2, slot: "primary" }])
		).toEqual([{ index: 0, message: "Only taunts have a slot number" }]);
	});

	test("Australium and Festive only on weapons", () => {
		expect(
			findLoadoutItemProblems([
				{ australium: true, defindex: 13, slot: "primary" },
				{ defindex: 1, festive: true, slot: "cosmetic" },
				{ australium: true, defindex: 25, slot: "pda" },
			])
		).toEqual([
			{ index: 1, message: "Only weapons can be Australium or Festive" },
			{ index: 2, message: "Only weapons can be Australium or Festive" },
		]);
	});
});

describe("killstreaks on a loadout", () => {
	const problems = (item: Partial<LoadoutItem>) =>
		findLoadoutItemProblems([{ defindex: 18, slot: "primary", ...item }]).map(
			({ message }) => message
		);

	test("a weapon and a sapper can have one, with a sheen", () => {
		expect(problems({ killstreak: 1 })).toEqual([]);
		expect(problems({ killstreak: 3, sheen: 7 })).toEqual([]);
		expect(problems({ killstreak: 2, sheen: 1, slot: "building" })).toEqual([]);
	});

	test("a cosmetic can't, and a sheen needs a Specialized one", () => {
		expect(problems({ killstreak: 3, slot: "cosmetic" })).toEqual([
			"Only weapons can have a killstreak",
		]);
		const needs = ["A sheen needs a Specialized or Professional Killstreak"];
		expect(problems({ killstreak: 1, sheen: 2 })).toEqual(needs);
		expect(problems({ sheen: 2 })).toEqual(needs);
	});

	test("only the sheens TF2 has are read", () => {
		const reads = (sheen: number) =>
			loadoutItemSchema.safeParse({
				defindex: 18,
				killstreak: 3,
				sheen,
				slot: "primary",
			}).success;
		expect([0, 1, 7, 8].map(reads)).toEqual([false, true, true, false]);
	});
});

describe("killstreakers on a loadout", () => {
	test("TF2's seven, by id", () => {
		expect(KILLSTREAKERS.at(0)).toEqual({ id: 2002, name: "Fire Horns" });
		expect(KILLSTREAKERS.at(-1)).toEqual({ id: 2008, name: "Hypno-Beam" });
	});

	test("only a Professional killstreak keeps one", () => {
		const look = { killstreak: 3, killstreaker: 2004, sheen: 1 };
		expect(killstreakFor("primary", look)).toEqual(look);
		expect(killstreakFor("primary", { ...look, killstreak: 2 })).toEqual({
			killstreak: 2,
			sheen: 1,
		});
		expect(
			findLoadoutItemProblems([
				{ defindex: 18, slot: "primary", ...look, killstreak: 2 },
			])
		).toEqual([
			{ index: 0, message: "A killstreaker needs a Professional Killstreak" },
		]);
	});
});

describe("spells on a loadout", () => {
	test("ids and link codes are each their own", () => {
		const { length } = LOADOUT_SPELLS;
		expect(new Set(LOADOUT_SPELLS.map(({ id }) => id)).size).toBe(length);
		expect(new Set(LOADOUT_SPELLS.map(({ code }) => code)).size).toBe(length);
		expect(LOADOUT_SPELLS.every(({ code }) => LINK_CODE.test(code))).toBe(true);
	});

	test("a weapon has the spells of its class and slot", () => {
		const names = (...item: Parameters<typeof spellsFor>) =>
			spellsFor(...item).map(({ id }) => id);
		expect(names("soldier", "primary")).toEqual(["exorcism", "squash-rockets"]);
		expect(names("soldier", "melee")).toEqual(["exorcism"]);
		expect(names("scout", "taunt")).toEqual([]);
		expect(names("scout", "cosmetic")).toHaveLength(13);
	});

	test("one of each kind, only where it goes", () => {
		expect(
			spellProblem("spy", "cosmetic", [
				"die-job",
				"headless-horseshoes",
				"voices-from-below",
			])
		).toBeUndefined();
		expect(
			spellProblem("spy", "cosmetic", ["die-job", "spectral-spectrum"])
		).toBe("Spectral Spectrum can't go with another spell of its kind");
		expect(spellProblem("scout", "primary", ["squash-rockets"])).toBe(
			"This item can't have Squash Rockets"
		);
		expect(
			findLoadoutItemProblems([
				{ defindex: 1, slot: "cosmetic", spells: ["exorcism"] },
			])
		).toEqual([{ index: 0, message: "This item can't have Exorcism" }]);
	});
});

describe("Strange Parts on a loadout", () => {
	const problems = (item: LoadoutItem) =>
		findLoadoutItemProblems([item]).map((problem) => problem.message);
	const strange = (parts: number[]): LoadoutItem => ({
		defindex: 18,
		parts,
		quality: "strange",
		slot: "primary",
	});

	test("up to three on a Strange weapon, in the player's order", () => {
		for (const item of [strange([82, 39, 21]), strange([])]) {
			expect(loadoutItemSchema.parse(item)).toEqual(item);
			expect(problems(item)).toEqual([]);
		}
		expect(loadoutItemSchema.safeParse(strange([39, 40, 21, 82])).success).toBe(
			false
		);
	});

	test("each once, and only what Titan's servers count", () => {
		expect(problems(strange([39, 39]))).toEqual([
			"Each Strange Part goes on once",
		]);
		expect(problems(strange([39, 81]))).toEqual([
			"Titan's servers do not count this Strange Part",
		]);
	});

	test("nothing else has parts", () => {
		const refused = ["Only Strange weapons can have Strange Parts"];
		expect(problems({ defindex: 18, parts: [39], slot: "primary" })).toEqual(
			refused
		);
		expect(
			problems({
				defindex: 378,
				parts: [],
				quality: "strange",
				slot: "cosmetic",
			})
		).toEqual(refused);
	});
});

describe("loadout contract", () => {
	test("create input defaults to private and refuses unknown fields", () => {
		const input = loadoutContract.createInput.parse({
			name: "  Stock Scout  ",
			payload: STOCK_SCOUT_PAYLOAD,
		});
		expect(input.visibility).toBe("private");
		expect(input.name).toBe("Stock Scout");
		expect(
			loadoutContract.createInput.safeParse({
				name: "x",
				ownerId: "a".repeat(24),
				payload: STOCK_SCOUT_PAYLOAD,
			}).success
		).toBe(false);
	});

	test("a weapon keeps its skin, wear and effect", () => {
		const payload: Loadout["Payload"] = {
			...STOCK_SCOUT_PAYLOAD,
			items: [
				{ defindex: 13, skin: 3, slot: "primary", unusual: 701, wear: 2 },
			],
		};
		expect(
			loadoutContract.createInput.parse({ name: "Owl", payload }).payload
		).toEqual(payload);
	});

	test("any item has any of TF2's qualities, a made-up one is refused", () => {
		const read = (item: object) => loadoutItemSchema.safeParse(item).data;
		for (const item of [
			{ defindex: 18, quality: "strange", slot: "primary", unusual: 701 },
			{ defindex: 30, quality: "collectors", slot: "pda2" },
			{ defindex: 378, quality: "vintage", slot: "cosmetic" },
			{ defindex: 167, quality: "normal", slot: "taunt" },
		] as const) {
			expect(read(item)).toEqual(item);
			expect(findLoadoutItemProblems([item])).toEqual([]);
		}
		expect(read({ defindex: 18, slot: "primary" })?.quality).toBeUndefined();
		expect(
			read({ defindex: 18, quality: "golden", slot: "primary" })
		).toBeUndefined();
	});

	test("an update must change something", () => {
		expect(loadoutContract.updateInput.safeParse({}).success).toBe(false);
		expect(
			loadoutContract.updateInput.safeParse({ visibility: "public" }).success
		).toBe(true);
	});

	test("browse filters default the sort and refuse an unknown class", () => {
		expect(loadoutContract.browseFilters.parse({ class: "spy" })).toEqual({
			class: "spy",
			sort: "new",
		});
		expect(
			loadoutContract.browseFilters.safeParse({ class: "civilian" }).success
		).toBe(false);
		expect(
			loadoutContract.browseFilters.safeParse({ sort: "oldest" }).success
		).toBe(false);
	});

	test("list rows carry only the preview fields", () => {
		expect(loadoutContract.previewKeys.toSorted()).toEqual(
			[...Object.keys(STOCK_SCOUT_PAYLOAD), "random"].toSorted()
		);
	});
});

describe("names", () => {
	test("one line of plain text, 1 to 80 characters", () => {
		const accepts = (name: string) =>
			creationNameSchema.safeParse(name).success;
		expect(accepts("Tab\there")).toBe(false);
		expect(accepts("two\nlines")).toBe(false);
		expect(accepts("C1\u0085")).toBe(false);
		expect(accepts("Bold <b>hat</b>")).toBe(false);
		expect(accepts("Über Scout ☆ <3")).toBe(true);
		expect(accepts("a".repeat(81))).toBe(false);
		expect(accepts("   ")).toBe(false);
	});
});
