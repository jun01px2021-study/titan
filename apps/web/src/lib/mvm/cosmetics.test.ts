import { describe, expect, test } from "bun:test";

import {
	customModelOf,
	isHuman,
	lookOf,
	onlyLooks,
	samePlace,
	stagePaint,
	withLook,
	withoutCosmetic,
} from "./cosmetics";
import type { ItemAttributes } from "./mission";

const HAT = "Team Captain";
const block = (
	item: string,
	...rows: readonly (readonly [string, string])[]
): ItemAttributes => ({
	attributes: rows.map(([name, value], at) => ({ id: `${at}`, name, value })),
	id: item,
	item,
});
const rowsOf = (entries: readonly ItemAttributes[]) =>
	entries.map(({ attributes, item }) => [
		item,
		...attributes.map(({ name, value }) => `${name} ${value}`),
	]);

const TEAM_SPIRIT = { blu: 0x58_85_a2, red: 0xb8_38_3b };

describe("the looks of a cosmetic", () => {
	test("a plain paint is one attribute", () => {
		const painted = withLook([], HAT, { paint: 0xe6_e6_e6 });
		expect(rowsOf(painted)).toEqual([[HAT, "set item tint RGB 15132390"]]);
		expect(lookOf(painted, "the team captain")).toEqual({ paint: 0xe6_e6_e6 });
	});

	test("a team paint is two, and a robot shows its BLU side", () => {
		const painted = withLook([], HAT, { paint: TEAM_SPIRIT.red });
		expect(rowsOf(painted)).toEqual([
			[
				HAT,
				`set item tint RGB ${TEAM_SPIRIT.red}`,
				`set item tint RGB 2 ${TEAM_SPIRIT.blu}`,
			],
		]);
		expect(lookOf(painted, HAT).paint).toBe(TEAM_SPIRIT.blu);
		const plain = withLook(painted, HAT, { paint: 0x14_14_14 });
		expect(rowsOf(plain)).toEqual([[HAT, "set item tint RGB 1315860"]]);
	});

	test("a change keeps every other attribute and item", () => {
		const entries = [
			block("Fists of Steel", ["damage bonus", "2"]),
			block(
				HAT,
				["max health additive bonus", "50"],
				["SET ITEM TINT RGB", "1"]
			),
		];
		const next = withLook(entries, HAT, { effect: 13, style: 0 });
		expect(rowsOf(next)).toEqual([
			["Fists of Steel", "damage bonus 2"],
			[
				HAT,
				"max health additive bonus 50",
				"SET ITEM TINT RGB 1",
				"attach particle effect 13",
				"item style override 0",
			],
		]);
		expect(rowsOf(withLook(next, HAT, { paint: undefined }))[1]).toEqual([
			HAT,
			"max health additive bonus 50",
			"attach particle effect 13",
			"item style override 0",
		]);
	});

	test("the last of two blocks counts and is the one that changes", () => {
		const twice = [
			block(HAT, ["attach particle effect", "13"]),
			block(HAT, ["attach particle effect", "14"]),
		];
		expect(lookOf(twice, HAT).effect).toBe(14);
		const next = withLook(twice, HAT, { effect: 17 });
		expect(lookOf(next, HAT).effect).toBe(17);
		expect(withLook(next, HAT, { effect: undefined })).toEqual([]);
	});

	test("a number that is no colour is no paint", () => {
		const odd = block(HAT, ["set item tint RGB", "0"]);
		expect(lookOf([odd], HAT)).toEqual({});
		expect(lookOf([block(HAT, ["set item tint RGB", "1.5"])], HAT)).toEqual({});
	});

	test("a cosmetic taken off takes its looks along, nothing else", () => {
		const bot = {
			itemAttributes: [
				block(HAT, ["attach particle effect", "13"]),
				block("Gibus", ["set item tint RGB", "1"]),
			],
			items: [HAT, "Gibus", "Fists of Steel"],
		};
		expect(withoutCosmetic(bot, HAT)).toEqual({
			itemAttributes: [bot.itemAttributes[1] as ItemAttributes],
			items: ["Gibus", "Fists of Steel"],
		});
	});

	test("a block of looks alone is the Cosmetics tab's", () => {
		expect(onlyLooks(block(HAT, ["Set Item Tint RGB 2", "1"]))).toBe(true);
		expect(onlyLooks(block(HAT, ["damage bonus", "1"]))).toBe(false);
		expect(onlyLooks(block(HAT))).toBe(false);
	});
});

describe("the paint on the 3D robot", () => {
	test("the RED side alone stays red", () => {
		expect(stagePaint(TEAM_SPIRIT.blu)).toBe(TEAM_SPIRIT.blu);
		expect(stagePaint(0x12_34_56)).toBe(0x12_34_56);
		expect(stagePaint(TEAM_SPIRIT.red)).toBe(TEAM_SPIRIT.red + 1);
	});
});

test("two cosmetics on one part of the body are named together", () => {
	expect(
		samePlace([
			{ name: "Hat", regions: ["hat"] },
			{ name: "Glasses", regions: ["glasses", "face"] },
			{ name: "Mask", regions: ["face", "hat"] },
			{ name: "Unknown", regions: [] },
		])
	).toEqual([
		["Hat", "Mask"],
		["Glasses", "Mask"],
	]);
});

test("models of a robot that only Rafmod reads", () => {
	const extra = [
		{ key: "usecustommodel", value: "models/bots/a.mdl" },
		{ key: "UseHumanModel", value: "2" },
	];
	expect(customModelOf(extra)).toBe("models/bots/a.mdl");
	expect(isHuman(extra)).toBe(true);
	expect(customModelOf([])).toBe("");
	expect(isHuman([{ key: "UseHumanModel", value: "0" }])).toBe(false);
});
