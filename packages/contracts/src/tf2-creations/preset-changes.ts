// Several classes and presets of the loadout page changed in one request
// (#1912): "Use on all classes". Saved together or not at all.

import { z } from "zod";

import { loadoutPresetSchema } from "../loadout-presets";
import {
	LOADOUT_WEAPON_SLOTS,
	setWeaponBodySchema,
	WEAPON_CLASSES,
	weaponSlotSchema,
} from "../weapon-loadout";
import { presetLoadoutsSchema } from "./active";
import { loadoutContract } from "./loadout";

/** Changes in one request: every class of a hundred presets. */
const PRESET_CHANGES_MAX = 100 * WEAPON_CLASSES.length;

/** What one class wears in one preset. */
export const presetChangeSchema = z
	.object({
		/**
		 * The weapons kept in MvM to hold in these weapon slots; null for none. A
		 * kept weapon goes first in game, so a TF2 weapon needs its slot free.
		 */
		kept: z
			.array(setWeaponBodySchema.extend({ slot: weaponSlotSchema }).strict())
			.max(LOADOUT_WEAPON_SLOTS.length)
			.optional(),
		payload: loadoutContract.payload,
		preset: loadoutPresetSchema,
	})
	.strict();
export type PresetChange = z.infer<typeof presetChangeSchema>;

/** `PUT /api/tf2/creations/loadouts/active/presets` body. */
export const savePresetsSchema = z
	.object({
		changes: z
			.array(presetChangeSchema)
			.min(1)
			.max(PRESET_CHANGES_MAX)
			.refine(
				(changes) =>
					new Set(
						changes.map(({ payload, preset }) => `${preset} ${payload.class}`)
					).size === changes.length,
				"Each class of a preset can change only once."
			),
	})
	.strict();

/** Its answer: every preset that changed, with all its classes. */
export const savedPresetsSchema = presetLoadoutsSchema
	.pick({ enabled: true })
	.extend({
		presets: z.array(
			presetLoadoutsSchema
				.pick({ loadouts: true })
				.extend({ preset: loadoutPresetSchema })
		),
	});
export type SavedPresets = z.infer<typeof savedPresetsSchema>;
