/// <reference types="bun" />
// Wear and its Undo on the loadout page (#2031): nothing of what the class
// wore before is lost, a kept weapon and unsaved picks included.
import { describe, expect, test } from "bun:test";
import type { PresetLoadout } from "@hype/contracts/tf2-creations/active";
import {
	WEAPON_CLASSES,
	type WeaponCopy,
	type WeaponLoadout,
} from "@hype/contracts/weapon-loadout";

import type { LoadoutSummary } from "@/components/tf2/loadouts/loadout-queries";

import { pickedIn } from "../use-weapon-loadout";
import { keptNote } from "./loadout-bar";
import { isWorn } from "./wear-button";
import {
	undoChange,
	wearChange,
	withKept,
	withWear,
	wornOn,
} from "./wear-change";

const [SCOUT] = WEAPON_CLASSES;
const { 8: SPY } = WEAPON_CLASSES;
const COPY = "6b17c15cc0fdef37b62cd289";
const PLACE = { classType: SCOUT.classType, preset: 2, slot: 0 };

const copyFor = (classType: number, slot: number): WeaponCopy =>
	({
		attrs: [],
		classType,
		defindex: 13,
		icon: null,
		inventoryId: COPY,
		itemId: "6b17c15cc0fdef37b62cd290",
		name: "Robot Scattergun",
		quality: "Rare",
		slot,
		source: "robot",
		wear: null,
	}) as WeaponCopy;

const keptBy = (classType: number, slot: number): WeaponLoadout => ({
	copies: [copyFor(classType, slot)],
	presets: [
		{ picks: [{ classType, inventoryId: COPY, slot }], preset: PLACE.preset },
	],
});
const KEPT = keptBy(SCOUT.classType, 0);

const row = (
	payload: LoadoutSummary["payload"],
	slug = "aaaaaaaaaa"
): LoadoutSummary =>
	({
		createdAt: "2026-12-25T00:00:00.000Z",
		id: "6b17c15cc0fdef37b62cd291",
		kind: "loadout",
		name: "Fast legs",
		owner: { avatar: null, id: "6b17c15cc0fdef37b62cd292", name: "Player" },
		payload,
		saveCount: 0,
		slug,
		updatedAt: "2026-12-25T00:00:00.000Z",
		visibility: "public",
	}) as unknown as LoadoutSummary;

const SCATTERGUN = row({
	class: "scout",
	held: "primary",
	items: [{ defindex: 45, slot: "primary" }],
	schemaVersion: 1,
});
const FORMER: PresetLoadout = {
	class: "scout",
	name: "Scout C",
	payload: {
		class: "scout",
		held: "melee",
		items: [{ defindex: 44, slot: "melee" }],
		schemaVersion: 1,
	},
	saved: null,
	slug: "bbbbbbbbbb",
};

const wear = (mine: boolean, of = SCATTERGUN) =>
	wearChange({ cls: SCOUT, kept: KEPT, mine, preset: 2, row: of });

describe("wearing a loadout", () => {
	test("frees the slot of a kept weapon in the way, and Undo fills it", () => {
		const change = wear(true);
		const freed = withKept(KEPT, change);
		expect(pickedIn(freed, PLACE)).toBeNull();
		const back = withKept(freed, undoChange(change, FORMER));
		expect(pickedIn(back, PLACE)).toBe(COPY);
	});

	test("leaves a kept weapon that is not in the way", () => {
		const change = wear(true, row(FORMER.payload));
		expect(pickedIn(withKept(KEPT, change), PLACE)).toBe(COPY);
	});

	test("a random weapon slot frees the kept weapon too (#2285)", () => {
		const change = wear(
			true,
			row({
				...FORMER.payload,
				random: [{ from: "all", items: [], slot: "primary" }],
			})
		);
		expect(pickedIn(withKept(KEPT, change), PLACE)).toBeNull();
	});

	test("the Spy's kept revolver makes room for a revolver", () => {
		const change = wearChange({
			cls: SPY,
			kept: keptBy(SPY.classType, 0),
			mine: true,
			preset: 2,
			row: row({
				class: "spy",
				held: "secondary",
				items: [{ defindex: 61, slot: "secondary" }],
				schemaVersion: 1,
			}),
		});
		expect(change.back).toEqual([{ inventoryId: COPY, slot: 0 }]);
	});

	test("shows the player's own as saved, and another player's as not", () => {
		const nothing = { enabled: true, loadouts: [] };
		const own = wornOn(withWear(nothing, wear(true)), "scout");
		expect(own?.saved?.slug).toBe(SCATTERGUN.slug);
		expect(isWorn(own, SCATTERGUN, true)).toBe(true);
		const copy = wornOn(withWear(nothing, wear(false)), "scout");
		expect(copy?.saved).toBeNull();
		expect(isWorn(copy, SCATTERGUN, false)).toBe(true);
		expect(isWorn(FORMER, SCATTERGUN, false)).toBe(false);
	});
});

describe("undo", () => {
	test("of a class that wore nothing takes the loadout off", () => {
		const { row: shown, wear: sent } = undoChange(wear(true), null);
		expect(shown).toBeNull();
		expect(sent).toMatchObject({ class: "scout", slug: null });
	});

	test("puts unsaved picks back with the loadout they began with", () => {
		expect(undoChange(wear(true), FORMER).wear).toMatchObject({
			from: null,
			slug: FORMER.slug,
		});
		const saved = {
			changed: true,
			name: "Old",
			slug: "cccccccccc",
			visibility: "private" as const,
		};
		expect(undoChange(wear(true), { ...FORMER, saved }).wear).toMatchObject({
			from: "cccccccccc",
			slug: FORMER.slug,
		});
	});

	test("puts a saved loadout back as itself", () => {
		const saved = {
			changed: false,
			name: "Old",
			slug: FORMER.slug,
			visibility: "private" as const,
		};
		expect(
			undoChange(wear(true), { ...FORMER, saved }).wear
		).not.toHaveProperty("from");
	});
});

test("a kept weapon in a slot is named as not part of the loadout", () => {
	expect(keptNote(KEPT, SCOUT, 2)).toContain("Robot Scattergun");
	expect(keptNote(KEPT, SCOUT, 0)).toBeNull();
});
