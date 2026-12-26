// When a loadout changes by itself (#2024). Pure rules, no database.
import { describe, expect, test } from "bun:test";
import {
	LAYER_MAX,
	PRESET_ID_MAX,
	type PresetMoment,
} from "@hype/contracts/loadout-presets";
import { LOADOUT_PRESET_MAX } from "@hype/game-contract";

import { defaultPresets, type PresetList } from "./list";
import { isDue, momentsOf, presetForMoment } from "./moments";

const MEDIC = 7;
const SCOUT = 1;
const first = () => 0;

/** A to H, with Medic tied to C. */
function withMedic(change: Partial<PresetList> = {}): PresetList {
	const list = { ...defaultPresets(), ...change };
	const [, , third] = list.presets;
	if (third) {
		third.classes = [MEDIC];
	}
	return list;
}

test("the game contract and the website know the same numbers", () => {
	expect(LOADOUT_PRESET_MAX).toBe(PRESET_ID_MAX);
	expect(LAYER_MAX).toBeLessThan(2 ** 31);
});

test("a map starts with a round and a round with a spawn", () => {
	const settings: PresetMoment[] = ["spawn", "round", "map"];
	const due = (when: PresetMoment | "class") =>
		settings.filter((setting) => isDue(setting, when));
	expect(due("spawn")).toEqual(["spawn"]);
	expect(due("round")).toEqual(["spawn", "round"]);
	expect(due("map")).toEqual(settings);
	expect(due("class")).toEqual([]);
	expect(isDue(null, "map")).toBe(false);
});

describe("a preset tied to a class", () => {
	const onClass = (list: PresetList, current: number, classType: number) =>
		presetForMoment(list, current, { classType, when: "class" }, first);

	test("is taken, and the next class goes back", () => {
		expect(onClass(withMedic(), 0, MEDIC)).toEqual({ before: 0, preset: 2 });
		expect(onClass(withMedic({ before: 0 }), 2, SCOUT)).toEqual({
			before: null,
			preset: 0,
		});
	});

	test("nothing moves for a class without one, or when it is in use", () => {
		expect(onClass(withMedic(), 1, SCOUT)).toEqual({ before: null, preset: 1 });
		expect(onClass(withMedic(), 2, MEDIC)).toEqual({ before: null, preset: 2 });
	});
});

describe("a random preset", () => {
	const onSpawn = (list: PresetList, classType: number) =>
		presetForMoment(list, 0, { classType, when: "spawn" }, first).preset;

	test("is another one than now, only when it is due", () => {
		expect(onSpawn(withMedic({ randomPreset: "spawn" }), SCOUT)).toBe(1);
		expect(onSpawn(withMedic({ randomPreset: "map" }), SCOUT)).toBe(0);
		expect(onSpawn(withMedic(), SCOUT)).toBe(0);
	});

	test("never replaces the one of a class", () => {
		expect(onSpawn(withMedic({ randomPreset: "spawn" }), MEDIC)).toBe(0);
	});
});

test("the game only tells what something waits for", () => {
	expect(momentsOf(defaultPresets(), 0, false)).toBeUndefined();
	expect(momentsOf(withMedic(), 0, false)).toEqual({ class: true });
	expect(momentsOf(withMedic(), 0, true)).toBeUndefined();
	expect(momentsOf(withMedic({ randomPreset: "map" }), 0, false)).toEqual({
		class: true,
		when: "map",
	});
});
