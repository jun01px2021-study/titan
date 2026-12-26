// A loadout to draw without a server: for the preview boards and the tests.
import type { LoadoutPresetView } from "@hype/contracts/loadout-presets";
import { LOADOUT_PRESETS, presetLetter } from "@hype/contracts/preset-ids";

import type {
	LoadoutPresetsResponse,
	LoadoutSlotDef,
	LoadoutSlotView,
} from "./types";

export const samplePreset = (
	id: number,
	more: Partial<LoadoutPresetView> = {}
): LoadoutPresetView => ({
	classes: [],
	id,
	locks: [],
	name: presetLetter(id),
	named: false,
	perClass: false,
	shuffle: null,
	...more,
});

/** Presets A to H with these slots; the views of a layer are its picks. */
export const sampleLoadout = (
	layers: Record<number, LoadoutSlotView[]>,
	more: Partial<LoadoutPresetsResponse> = {}
): LoadoutPresetsResponse => {
	const defs = new Map<number, LoadoutSlotDef>();
	for (const { category, group, label, slot } of Object.values(layers).flat()) {
		defs.set(slot, { category, group, label, slot });
	}
	return {
		activePreset: 0,
		layers: Object.fromEntries(
			Object.entries(layers).map(([layer, views]) => [
				layer,
				views.filter((view) => view.item || view.random),
			])
		),
		presets: Array.from({ length: LOADOUT_PRESETS }, (_, id) =>
			samplePreset(id)
		),
		randomPreset: null,
		serverPresets: {},
		slots: [...defs.values()],
		...more,
	};
};
