/// <reference types="bun" />
import { describe, expect, test } from "bun:test";
import { medalItemFunction } from "@hype/contracts/medal-items";

import type { PreviewItem } from "../preview/preview-data";
import { type InspectKind, inspectKind } from "./inspect-kind";

const HEAD = {
	amountCents: 100,
	claimedAt: "2026-12-01T00:00:00.000Z",
	victim: { name: "Player" },
} as unknown as PreviewItem["head"];

/** A Lvl 1 Sentry. */
const PET = { skin: 0, species: 69 } as unknown as PreviewItem["pet"];
/** A species that the site has no file of. */
const NEW_PET = { skin: 0, species: 9999 } as unknown as PreviewItem["pet"];

const SHOWN: readonly [string, PreviewItem, InspectKind][] = [
	["a kept weapon", { name: "W", serial: 7, type: "Custom Weapon" }, "model"],
	["a custom taunt", { function: "floss", name: "T", type: "Taunt" }, "model"],
	[
		"an Unusual custom taunt",
		{
			function: "floss",
			name: "T",
			type: "Taunt",
			unusual: { id: 13, name: "Burning Flames" },
		},
		"model",
	],
	[
		"a Backbling",
		{ function: "bucket", name: "B", type: "Backbling" },
		"model",
	],
	["a mini hat", { function: "dueler", name: "D", type: "Mini Hat" }, "model"],
	[
		"a robot head",
		{
			image: "/art/items/robot-head-spy.webp",
			name: "R",
			type: "Robot Head",
		},
		"model",
	],
	["a bounty head", { head: HEAD, name: "H", type: "Bounty Head" }, "head"],
	["a pet", { name: "P", pet: PET, type: "Pet" }, "model"],
	["a pet of the catalog", { name: "Seal", type: "Pet" }, "model"],
	[
		"an Unusual pet",
		{
			name: "P",
			pet: PET,
			type: "Pet",
			unusual: { id: 13, name: "Burning Flames" },
		},
		"model",
	],
	[
		"a TF2 item on its class",
		{
			name: "Team Captain",
			tf2: {
				figure: { cls: "soldier", pick: { defindex: 378 }, slot: "cosmetic" },
				icon: "x",
				slot: "Cosmetic",
			},
		},
		"model",
	],
	[
		"a medal",
		{ function: medalItemFunction("career-2-1"), name: "M", type: "Medal" },
		"medal",
	],
	[
		"a title",
		{ function: "", name: "The Brave", type: "Player Title" },
		"moving",
	],
	[
		"a name dye",
		{ function: "FF0000,0000FF", name: "N", type: "Name Dye" },
		"moving",
	],
	[
		"a trail",
		{
			function: "materials/trail/icloud.vmt",
			image: "images/items/trails/icloud.png",
			name: "T",
			type: "Trail",
		},
		"moving",
	],
	[
		"an emote",
		{
			function: "1857",
			image: "images/items/emotes/1857.png",
			name: "E",
			type: "Emote",
		},
		"moving",
	],
	[
		"an Unusual item with only a picture",
		{ name: "C", type: "Chest", unusual: { id: 13, name: "Burning Flames" } },
		"moving",
	],
];

const FLAT: readonly [string, PreviewItem][] = [
	["a weapon in general", { name: "W", type: "Custom Weapon" }],
	["a pet without a model", { name: "P", pet: NEW_PET, type: "Pet" }],
	["a pet copy without its looks", { name: "P", serial: 7, type: "Pet" }],
	["pet food", { name: "Banana", type: "Pet Food" }],
	["a chest", { name: "C", type: "Chest" }],
	["a robot head without its picture", { name: "R", type: "Robot Head" }],
	["an item without a type", { name: "?" }],
	["a sound", { function: "x", name: "S", type: "Death Cry" }],
	[
		"a TF2 item the 3D merc can't show",
		{
			name: "Team Captain",
			serial: 7,
			tf2: { icon: "x", slot: "Cosmetic" },
			type: "Custom Weapon",
		},
	],
];

describe("what Inspect opens", () => {
	for (const [what, item, kind] of SHOWN) {
		test(`${what} opens as ${kind}`, () => {
			expect(inspectKind(item)).toBe(kind);
		});
	}

	for (const [what, item] of FLAT) {
		test(`${what} has no Inspect button`, () => {
			expect(inspectKind(item)).toBeNull();
		});
	}

	test("a kept weapon that is no TF2 item has no model", () => {
		const weapon: PreviewItem = {
			name: "W",
			serial: 7,
			type: "Custom Weapon",
		};
		expect(inspectKind(weapon, { defindex: null })).toBeNull();
		expect(inspectKind(weapon, { defindex: 15 })).toBe("model");
		expect(inspectKind(weapon, null)).toBe("model");
	});
});
