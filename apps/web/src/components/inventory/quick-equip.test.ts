/// <reference types="bun" />
// One press of Equip (#2030): where the item goes, when it asks instead, and
// what Undo puts back.
import { describe, expect, test } from "bun:test";

import { quickChange, undoOf } from "./quick-equip";
import type { LoadoutResponse, LoadoutSlotView } from "./types";

const slot = (
	number: number,
	group: string,
	held: Partial<LoadoutSlotView> = {}
): LoadoutSlotView => ({
	category: group,
	favourite: false,
	group,
	item: null,
	label: `${group} ${number}`,
	poolSize: null,
	random: false,
	rolled: null,
	slot: number,
	...held,
});
const item = (itemId: string, serial: number | null = null) =>
	({ itemId, name: itemId, serial }) as LoadoutSlotView["item"];
const loadout = (...slots: LoadoutSlotView[]): LoadoutResponse =>
	({
		activePreset: 1,
		presets: [
			{ preset: 0, slots: slots.map(({ slot: n, group }) => slot(n, group)) },
			{ preset: 1, slots },
		],
	}) as LoadoutResponse;

const CONGA = { id: "copy", itemId: "conga", serial: 7 };

describe("one press of Equip", () => {
	test("goes in the first free slot of the loadout in use", () => {
		const change = quickChange(
			CONGA,
			[2, 3],
			loadout(slot(2, "Emotes", { item: item("robot") }), slot(3, "Emotes"))
		);
		expect(change?.save).toMatchObject({
			changes: [{ body: { inventoryId: "copy" }, slot: { slot: 3 } }],
			preset: 1,
		});
		expect(change && undoOf(change)).toMatchObject({
			changes: [{ body: null, slot: { slot: 3 } }],
			preset: 1,
		});
	});

	test("asks when every slot is full, or when it is worn already", () => {
		const full = [2, 3].map((n) => slot(n, "Emotes", { item: item("robot") }));
		expect(quickChange(CONGA, [2, 3], loadout(...full))).toBeNull();
		const worn = slot(2, "Emotes", { item: item("conga") });
		expect(
			quickChange(CONGA, [2, 3], loadout(worn, slot(3, "Emotes")))
		).toBeNull();
		expect(quickChange(CONGA, [9], loadout(worn))).toBeNull();
	});

	test("Undo puts back a random slot and the very title, and nothing it cannot tell", () => {
		const undo = (held: Partial<LoadoutSlotView>) => {
			const change = quickChange(CONGA, [5], loadout(slot(5, "Title", held)));
			return change && undoOf(change)?.changes[0]?.body;
		};
		expect(undo({ poolSize: 3, random: true })).toEqual({ random: true });
		expect(undo({ copyId: "old", item: item("king", 4) })).toEqual({
			inventoryId: "old",
		});
		expect(undo({ item: item("trail", 4) })).toBeUndefined();
	});
});
