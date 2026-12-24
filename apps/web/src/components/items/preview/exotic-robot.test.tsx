/// <reference types="bun" />
// The robot on an Exotic weapon's card (#1987): which cards keep room for it,
// which robot it is, and that nothing in 3D comes with the card itself.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import type { ItemWeapon } from "@hype/contracts/item-details";

import {
	allSwitches,
	renderWithSwitches,
} from "@/lib/testing/render-with-switches";

import { cardRobotOf, hasRobotStage } from "./exotic-robot-rule";
import { ItemPreviewCard } from "./item-preview-card";
import { shownItem } from "./preview-from";

const EXOTIC = {
	description: "",
	function: "",
	itemId: "6b17c15cc0fdef37b62cd290",
	name: "Giant Heavy's Minigun",
	quality: "Exotic",
	serial: 12_045,
	type: "Custom Weapon",
};

const WEAPON: ItemWeapon = {
	body: { giant: true, scale: 1.75 },
	classType: 6,
	defindex: 15,
	fits: "Heavy primary",
	held: [],
	slot: 0,
	source: "giant",
	stats: [],
	tier: "exotic",
};

const STAGE = "item-tip-stage";
const PICTURE = "item-tip-art";
const STATIC_IMPORT_RE = /^import\s[^;]*?from\s+"([^"]+)";/gm;

const staticImportsOf = (file: string) =>
	[
		...readFileSync(new URL(file, import.meta.url), "utf8").matchAll(
			STATIC_IMPORT_RE
		),
	].map((m) => m[1] ?? "");

describe("which cards keep room for a robot", () => {
	test("a copy of an Exotic kept weapon", () => {
		expect(hasRobotStage(EXOTIC)).toBe(true);
	});

	test("no weapon of another rarity, Mythic neither", () => {
		for (const quality of ["Common", "Legendary", "Mythic", null]) {
			expect(hasRobotStage({ ...EXOTIC, quality })).toBe(false);
		}
	});

	test("no other Exotic item, and no weapon that is not a copy", () => {
		expect(hasRobotStage({ ...EXOTIC, type: "Consumable" })).toBe(false);
		expect(hasRobotStage({ ...EXOTIC, serial: null })).toBe(false);
	});
});

describe("which robot the card shows", () => {
	test("the giant, its class and the weapon in its hands", () => {
		const robot = cardRobotOf(WEAPON);
		expect(robot?.body).toEqual({ giant: true, scale: 1.75 });
		expect(robot?.cls.id).toBe("heavy");
		expect(robot?.defindex).toBe(15);
		expect(robot?.slot).toBe(0);
	});

	test("a robot of normal size too", () => {
		const body = { giant: false, scale: 1 };
		expect(cardRobotOf({ ...WEAPON, body })?.body).toEqual(body);
	});

	test("none while the details are asked for, or without a robot", () => {
		expect(cardRobotOf(undefined)).toBeNull();
		expect(cardRobotOf({ ...WEAPON, body: null })).toBeNull();
		expect(cardRobotOf({ ...WEAPON, defindex: null })).toBeNull();
		expect(cardRobotOf({ ...WEAPON, classType: 0 })).toBeNull();
	});
});

describe("the card itself", () => {
	const card = (quality: string) =>
		renderWithSwitches(
			<ItemPreviewCard item={shownItem({ ...EXOTIC, quality })} />,
			allSwitches(true)
		);

	test("an Exotic opens with its picture in the room, and no 3D yet", () => {
		const html = card("Exotic");
		expect(html).toContain(STAGE);
		expect(html).toContain(PICTURE);
		expect(html).toContain("Minigun");
		expect(html).not.toContain("data-merc");
		expect(html).not.toContain("<canvas");
	});

	test("a Mythic and a Common one have only the picture", () => {
		for (const quality of ["Mythic", "Common"]) {
			const html = card(quality);
			expect(html).toContain(PICTURE);
			expect(html).not.toContain(STAGE);
		}
	});

	test("the 3D player is a chunk of its own", () => {
		expect(staticImportsOf("./exotic-robot.tsx")).not.toContain(
			"./robot-figure"
		);
		for (const file of ["./exotic-robot.tsx", "./item-preview-card.tsx"]) {
			expect(staticImportsOf(file).join()).not.toContain("weapon-merc");
		}
	});
});
