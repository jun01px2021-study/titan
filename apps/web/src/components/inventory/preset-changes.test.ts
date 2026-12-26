/// <reference types="bun" />
// What the preset list shows on the tap, before the server answered (#2024).
import { describe, expect, test } from "bun:test";
import { loadoutLayer } from "@hype/contracts/loadout-presets";

import {
	cleared,
	movedIds,
	showEdit,
	showOrder,
	withoutPreset,
	withPreset,
} from "./preset-changes";
import { sampleLoadout, samplePreset } from "./sample-loadout";
import type { LoadoutPresetsResponse, LoadoutSlotView } from "./types";

const trail: LoadoutSlotView = {
	category: "Trail",
	favourite: false,
	group: "Cosmetics",
	item: { itemId: "trail" } as LoadoutSlotView["item"],
	label: "Trail",
	poolSize: null,
	random: false,
	rolled: null,
	slot: 16,
};
const SCOUT = 1;
const DATA = sampleLoadout(
	{ 0: [trail], [loadoutLayer(0, SCOUT)]: [trail], 1: [trail] },
	{ serverPresets: { x: 0, y: 1 } }
);
const idsOf = (data: LoadoutPresetsResponse) => data.presets.map((p) => p.id);
const oneOf = (data: LoadoutPresetsResponse, id: number) =>
	data.presets.find((p) => p.id === id);

describe("one preset", () => {
	test("a new name is shown, and no name is the letter again", () => {
		const named = showEdit(DATA, { change: { name: " Spy night " }, id: 1 });
		expect(oneOf(named, 1)).toMatchObject({ name: "Spy night", named: true });
		expect(oneOf(named, 0)?.name).toBe("A");
		const back = showEdit(named, { change: { name: null }, id: 1 });
		expect(oneOf(back, 1)).toMatchObject({ name: "B", named: false });
	});

	test("a class belongs to one preset at most", () => {
		const one = showEdit(DATA, { change: { classes: [1, 8] }, id: 0 });
		const two = showEdit(one, { change: { classes: [8] }, id: 1 });
		expect(oneOf(two, 0)?.classes).toEqual([1]);
		expect(oneOf(two, 1)?.classes).toEqual([8]);
	});

	test("another change keeps the name", () => {
		const data = showEdit(DATA, { change: { perClass: true }, id: 2 });
		expect(oneOf(data, 2)).toMatchObject({ name: "C", perClass: true });
	});
});

describe("the list", () => {
	test("a preset moves one place, not past an end", () => {
		expect(movedIds(DATA.presets, 2, -1).slice(0, 4)).toEqual([0, 2, 1, 3]);
		expect(movedIds(DATA.presets, 0, 1).slice(0, 3)).toEqual([1, 0, 2]);
		expect(movedIds(DATA.presets, 0, -1)).toEqual(idsOf(DATA));
		expect(movedIds(DATA.presets, 7, 1)).toEqual(idsOf(DATA));
		expect(idsOf(showOrder(DATA, [7, 0])).slice(0, 3)).toEqual([7, 0, 1]);
	});

	test("a new one is last, a copy is after its source with all of it", () => {
		expect(idsOf(withPreset(DATA, samplePreset(8))).at(-1)).toBe(8);
		const copy = withPreset(DATA, samplePreset(8), 0);
		expect(idsOf(copy).slice(0, 3)).toEqual([0, 8, 1]);
		expect(copy.layers[8]).toEqual([trail]);
		expect(copy.layers[loadoutLayer(8, SCOUT)]).toEqual([trail]);
	});

	test("a deleted one goes with its picks and its servers", () => {
		const data = withoutPreset(DATA, 0, 1);
		expect(idsOf(data)).not.toContain(0);
		expect(Object.keys(data.layers)).toEqual(["1"]);
		expect(data.serverPresets).toEqual({ y: 1 });
		expect(data.activePreset).toBe(1);
	});

	test("clear empties one class, or the whole preset", () => {
		const scout = loadoutLayer(0, SCOUT);
		expect(Object.keys(cleared(DATA, scout).layers)).toEqual(["0", "1"]);
		expect(Object.keys(cleared(DATA, 0).layers)).toEqual(["1"]);
	});
});
