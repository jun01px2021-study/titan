// What a change of the preset list (#2024) looks like before the server has
// answered. Pure; use-presets.ts saves.
import type {
	ChangePresetBody,
	LoadoutPresetView,
} from "@hype/contracts/loadout-presets";
import {
	classOfLayer,
	layersOf,
	loadoutLayer,
	presetLetter,
	presetOfLayer,
} from "@hype/contracts/preset-ids";

import type { LoadoutPresetsResponse } from "./types";

export interface PresetEdit {
	change: ChangePresetBody;
	id: number;
}

/** A preset with a change in it. A class belongs to one preset at most. */
export function showEdit(
	data: LoadoutPresetsResponse,
	{ change, id }: PresetEdit
): LoadoutPresetsResponse {
	const { classes, name, ...rest } = change;
	return {
		...data,
		presets: data.presets.map((preset) => {
			if (preset.id !== id) {
				return classes?.some((one) => preset.classes.includes(one))
					? {
							...preset,
							classes: preset.classes.filter((one) => !classes.includes(one)),
						}
					: preset;
			}
			const next = { ...preset, ...rest, classes: classes ?? preset.classes };
			return name === undefined
				? next
				: {
						...next,
						name: name?.trim() || presetLetter(id),
						named: Boolean(name?.trim()),
					};
		}),
	};
}

/** The list in this order; one that is not named keeps its place at the end. */
export function showOrder(
	data: LoadoutPresetsResponse,
	ids: readonly number[]
): LoadoutPresetsResponse {
	const place = (id: number) => {
		const at = ids.indexOf(id);
		return at < 0 ? ids.length : at;
	};
	return {
		...data,
		presets: data.presets.toSorted((a, b) => place(a.id) - place(b.id)),
	};
}

/** The ids with one moved a place up (-1) or down (1). */
export function movedIds(
	presets: readonly { id: number }[],
	id: number,
	by: -1 | 1
): number[] {
	const ids = presets.map((preset) => preset.id);
	const from = ids.indexOf(id);
	const to = from + by;
	if (from < 0 || to < 0 || to >= ids.length) {
		return ids;
	}
	ids.splice(from, 1);
	ids.splice(to, 0, id);
	return ids;
}

/** The list with a new preset: last, or right after the one it was made from
 * and with what is in that one. */
export function withPreset(
	data: LoadoutPresetsResponse,
	added: LoadoutPresetView,
	source?: number
): LoadoutPresetsResponse {
	const others = data.presets.filter(({ id }) => id !== added.id);
	if (source === undefined) {
		return { ...data, presets: [...others, added] };
	}
	const layers = { ...data.layers };
	for (const layer of layersOf(source)) {
		const picks = data.layers[layer];
		if (picks) {
			layers[loadoutLayer(added.id, classOfLayer(layer))] = picks;
		}
	}
	const at = others.findIndex(({ id }) => id === source) + 1;
	return {
		...data,
		layers,
		presets: [...others.slice(0, at), added, ...others.slice(at)],
	};
}

const without = (
	layers: LoadoutPresetsResponse["layers"],
	gone: readonly number[]
): LoadoutPresetsResponse["layers"] =>
	Object.fromEntries(
		Object.entries(layers).filter(([layer]) => !gone.includes(Number(layer)))
	);

/** The list without a preset, and the one in use after that. */
export const withoutPreset = (
	data: LoadoutPresetsResponse,
	id: number,
	activePreset: number
): LoadoutPresetsResponse => ({
	...data,
	activePreset,
	layers: without(data.layers, layersOf(id)),
	presets: data.presets.filter((preset) => preset.id !== id),
	serverPresets: Object.fromEntries(
		Object.entries(data.serverPresets).filter(([, preset]) => preset !== id)
	),
});

/** Nothing in a preset, or in one class of it. */
export const cleared = (
	data: LoadoutPresetsResponse,
	layer: number
): LoadoutPresetsResponse => ({
	...data,
	layers: without(
		data.layers,
		classOfLayer(layer) === 0 ? layersOf(presetOfLayer(layer)) : [layer]
	),
});
