// The loadout check over item data held in memory: which items, skins, wears
// and effects a save accepts, and which files it needs.
import { describe, expect, test } from "bun:test";

import { titanTauntDefindex } from "@hype/contracts/taunts";
import type { Loadout } from "@hype/contracts/tf2-creations/loadout";
import {
	SKINS_FILE,
	type SkinsFile,
	TAUNTS_FILE,
	type TauntsFile,
	UNUSUALS_FILE,
	type UnusualsFile,
} from "@hype/contracts/tf2-items/skin";

import { createClassItems } from "../catalog/class-items";
import { Tf2CatalogUnavailable } from "../catalog/json-source";
import { checkLoadoutAgainstCatalog } from "./loadout-check";
import { createLookData } from "./look-data";

type Item = Loadout["Payload"]["items"][number];

const SKINS: SkinsFile = {
	legacy: {},
	skins: {
		"3": {
			grade: "elite",
			name: "Night Owl",
			picture: null,
			weapons: [200],
			wears: [1, 2],
		},
	},
	v: 1,
};
const TAUNTS: TauntsFile = {
	items: {
		"167": { classes: ["scout"], name: "High Five", picture: null },
		"463": { classes: ["heavy"], name: "Laugh", picture: null },
	},
	v: 1,
};
const UNUSUALS: UnusualsFile = {
	hat: { "13": "Burning Flames" },
	taunt: { "3001": "Showstopper" },
	v: 1,
	weapon: { "701": "Hot" },
};
const BASE_FILES: Record<string, unknown> = {
	"effects.json": { "13": "Burning Flames", "701": "Hot" },
	"items-scout.json": {
		items: {
			"13": { n: "Scattergun", s: "primary" },
			"45": { n: "The Force-a-Nature", s: "primary" },
			"126": { n: "Bill's Hat", s: "cosmetic" },
		},
	},
};
const ALL_FILES: Record<string, unknown> = {
	...BASE_FILES,
	[SKINS_FILE]: SKINS,
	[TAUNTS_FILE]: TAUNTS,
	[UNUSUALS_FILE]: UNUSUALS,
};

function check(
	items: Item[],
	files = ALL_FILES,
	random?: Loadout["Payload"]["random"]
) {
	const source = {
		configured: true,
		load: (name: string) =>
			name in files
				? Promise.resolve(files[name])
				: Promise.reject(new Tf2CatalogUnavailable(`${name} is missing`)),
	};
	return checkLoadoutAgainstCatalog(
		{ catalog: createClassItems(source), looks: createLookData(source) },
		{
			class: "scout",
			held: "primary",
			items,
			...(random && { random }),
			schemaVersion: 1,
		}
	);
}

test("what a random slot picks from is checked like a worn item", async () => {
	expect(
		await check([{ defindex: 13, slot: "primary" }], ALL_FILES, [
			{ from: "all", items: [], slot: "melee" },
			{
				from: "own",
				items: [
					{ defindex: 13, skin: 3, slot: "primary", wear: 1 },
					{ defindex: 126, slot: "primary" },
					{ defindex: 999, slot: "primary" },
				],
				slot: "primary",
			},
		])
	).toEqual([
		{
			message: "This item goes in the cosmetic slot",
			path: "random.1.items.1.slot",
		},
		{
			message: "Item 999 is not in the scout catalog",
			path: "random.1.items.2.defindex",
		},
	]);
});

describe("skins, wears and effects of a saved loadout", () => {
	test("a skinned unusual weapon, an unusual hat and an unusual taunt pass", async () => {
		expect(
			await check([
				{ defindex: 13, skin: 3, slot: "primary", unusual: 701, wear: 2 },
				{ defindex: 126, slot: "cosmetic", unusual: 13 },
				{ defindex: 167, slot: "taunt", unusual: 3001 },
			])
		).toEqual([]);
	});

	test("each thing an item can't have is named with its field", async () => {
		expect(
			await check([
				{ defindex: 45, skin: 3, slot: "primary", unusual: 13 },
				{ defindex: 126, skin: 3, slot: "cosmetic", unusual: 701 },
				{ defindex: 167, slot: "taunt", unusual: 13 },
			])
		).toEqual([
			{ message: "This item doesn't come in skin 3", path: "items.0.skin" },
			{
				message: "This weapon can't have unusual effect 13",
				path: "items.0.unusual",
			},
			{ message: "This item doesn't come in skin 3", path: "items.1.skin" },
			{ message: "There is no unusual effect 701", path: "items.1.unusual" },
			{
				message: "This taunt can't have unusual effect 13",
				path: "items.2.unusual",
			},
		]);
		expect(
			await check([{ defindex: 13, skin: 3, slot: "primary", wear: 5 }])
		).toEqual([
			{
				message: "Night Owl doesn't come in Battle Scarred",
				path: "items.0.wear",
			},
		]);
	});

	test("any weapon effect goes on any weapon, also without a skin", async () => {
		expect(
			await check([{ defindex: 45, slot: "primary", unusual: 701 }])
		).toEqual([]);
	});

	test("a spell must be one for the class", async () => {
		expect(
			await check([
				{ defindex: 13, slot: "primary", spells: ["exorcism"] },
				{ defindex: 126, slot: "cosmetic", spells: ["die-job"] },
			])
		).toEqual([]);
		expect(
			await check([
				{ defindex: 13, slot: "primary", spells: ["squash-rockets"] },
			])
		).toEqual([
			{
				message: "This item can't have Squash Rockets",
				path: "items.0.spells",
			},
		]);
	});

	test("a Titan taunt must be one the class has, with no effect of its own", async () => {
		const number = (slug: string) => titanTauntDefindex(slug) ?? -1;
		const floss = number("floss");
		const burpees = number("burpees");
		expect(
			await check(
				[
					{ defindex: floss, slot: "taunt" },
					{ defindex: number("moonwalk"), place: 2, slot: "taunt" },
				],
				BASE_FILES
			)
		).toEqual([]);
		expect(
			await check([
				{ defindex: burpees, slot: "taunt" },
				{ defindex: floss, place: 2, slot: "taunt", unusual: 3001 },
				{ defindex: 900_999, place: 3, slot: "taunt" },
				{ defindex: floss, slot: "melee" },
			])
		).toEqual([
			{
				message: `Item ${burpees} is not a scout taunt`,
				path: "items.0.defindex",
			},
			{
				message: "A Titan taunt has the effect of your own copy",
				path: "items.1.unusual",
			},
			{ message: "Item 900999 is not a scout taunt", path: "items.2.defindex" },
			{
				message: `Item ${floss} is not in the scout catalog`,
				path: "items.3.defindex",
			},
		]);
	});

	test("a taunt must be one the class has, in the taunt slot", async () => {
		expect(await check([{ defindex: 463, slot: "taunt" }])).toEqual([
			{ message: "Item 463 is not a scout taunt", path: "items.0.defindex" },
		]);
		expect(await check([{ defindex: 126, slot: "taunt" }])).toEqual([
			{ message: "Item 126 is not a scout taunt", path: "items.0.defindex" },
		]);
	});
});

describe("before skins.json, taunts.json and unusuals.json are there", () => {
	test("a loadout with only an unusual hat still saves", async () => {
		const hat = (unusual: number): Item[] => [
			{ defindex: 13, slot: "primary" },
			{ defindex: 126, slot: "cosmetic", unusual },
		];
		expect(await check(hat(13), BASE_FILES)).toEqual([]);
		expect(await check(hat(99), BASE_FILES)).toHaveLength(1);
	});

	test("a skin or a taunt is not saved unchecked", async () => {
		for (const item of [
			{ defindex: 13, skin: 3, slot: "primary" },
			{ defindex: 167, slot: "taunt" },
		] as const) {
			// biome-ignore lint/performance/noAwaitInLoops: one check at a time
			await expect(check([item], BASE_FILES)).rejects.toBeInstanceOf(
				Tf2CatalogUnavailable
			);
		}
	});
});
