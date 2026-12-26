// The numbers, limits and letters of the loadout presets (#2024) without zod
// and without the word filter, for client bundles
// (`@hype/contracts/loadout-presets` re-exports them next to its schemas).

/** The presets everyone starts with, A to H: 0 to 7. */
export const LOADOUT_PRESETS = 8;

/** Classes of TF2, by `classType` 1 to 9. */
export const PRESET_CLASS_MAX = 9;

/** The number of a class layer is the preset plus this times the class. */
export const LAYER_STEP = 100_000;

/** The highest number a preset can have. */
export const PRESET_ID_MAX = LAYER_STEP - 1;

/** The highest number a layer can have. */
export const LAYER_MAX = PRESET_ID_MAX + PRESET_CLASS_MAX * LAYER_STEP;

/** Not a limit players meet: it keeps one account from filling the database. */
export const PRESETS_GUARD = 1000;

export const PRESET_NAME_MAX = 32;

/** The layer of `preset` for a class, or for every class (0). */
export const loadoutLayer = (preset: number, classType = 0): number =>
	preset + LAYER_STEP * classType;

export const presetOfLayer = (layer: number): number => layer % LAYER_STEP;

/** The class of a layer; 0 is every class. */
export const classOfLayer = (layer: number): number =>
	Math.floor(layer / LAYER_STEP);

/** The layer for every class and the nine class layers of a preset. */
export const layersOf = (preset: number): number[] =>
	Array.from({ length: PRESET_CLASS_MAX + 1 }, (_, classType) =>
		loadoutLayer(preset, classType)
	);

/** The name of a preset its player gave none: A to Z, then "Preset 27". */
export const presetLetter = (preset: number): string =>
	preset < 26 ? String.fromCharCode(65 + preset) : `Preset ${preset + 1}`;

export const presetNameOf = (preset: {
	id: number;
	name?: string | null;
}): string => preset.name || presetLetter(preset.id);

/** When a preset shuffles by itself, or another preset is taken. */
export const PRESET_MOMENTS = ["spawn", "round", "map"] as const;

/** What a shuffle picks from. */
export const SHUFFLE_POOLS = ["favourites", "owned"] as const;
