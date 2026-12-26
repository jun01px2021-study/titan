// The preset tied to a server (#169), read from a profile: anything that is
// not a preset of that server means the current preset.
import { expect, test } from "bun:test";

import { activePreset } from "../game/items/common";
import { linkedPreset, serverPresetsOf } from "./loadout-servers";

const at = new Date();
const HERE = { _id: "6b17c15cc0fdef37b62cd289" };
const THERE = { _id: "6b17c15cc0fdef37b62cd290" };
const gameSettings = { loadoutPreset: 1 };

test("a server uses its own preset, every other one the current preset", () => {
	const profile = {
		gameSettings,
		serverPresets: { [HERE._id]: { at, preset: 0 } },
	};
	expect(linkedPreset(profile, HERE)).toBe(0);
	expect(activePreset(profile, HERE)).toBe(0);
	expect(linkedPreset(profile, THERE)).toBeNull();
	expect(activePreset(profile, THERE)).toBe(1);
	expect(activePreset(profile)).toBe(1);
	expect(serverPresetsOf(profile)).toEqual({ [HERE._id]: 0 });
});

test("a profile document keeps them in a Map", () => {
	const serverPresets = new Map([[HERE._id, { at, preset: 3 }]]);
	expect(linkedPreset({ serverPresets }, HERE)).toBe(3);
	expect(serverPresetsOf({ serverPresets })).toEqual({ [HERE._id]: 3 });
});

test("without one, or with a preset that does not exist, nothing changes", () => {
	for (const serverPresets of [
		undefined,
		null,
		{},
		{ [HERE._id]: { at, preset: 100_000 } },
		{ [HERE._id]: null },
	]) {
		const profile = { gameSettings, serverPresets };
		expect(activePreset(profile, HERE)).toBe(1);
		expect(serverPresetsOf(profile)).toBeUndefined();
	}
	expect(activePreset(null, HERE)).toBe(0);
});
