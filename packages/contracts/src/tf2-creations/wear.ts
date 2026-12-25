// Wear on the loadout page (#2031): a saved or shared loadout goes on a class
// of the chosen preset at once. What the class wore before is never lost: a
// loadout with unsaved picks is kept among the player's loadouts, and Undo
// puts it back.

import { z } from "zod";

import {
	creationNameSchema,
	slugSchema,
	TF_CLASSES,
	tfClassSchema,
} from "./common";
import { loadoutContract } from "./loadout";
import { presetChangeSchema } from "./preset-changes";

/**
 * The weapons kept in MvM to hold in these weapon slots; null for none. Left
 * out, a slot the loadout has a weapon for lets go of its kept one, because a
 * kept weapon goes first in game.
 */
const { kept } = presetChangeSchema.shape;

/** What one class wears from now on. */
export const wearSchema = z.union([
	z
		.object({
			class: tfClassSchema,
			/**
			 * Only in an Undo: the saved loadout these unsaved picks began with
			 * (`saved` of the preset answer), or null for none.
			 */
			from: slugSchema.nullable().optional(),
			kept,
			/**
			 * One of my own loadouts, or one I can open: I wear a copy of that.
			 * null: my own Steam items.
			 */
			slug: slugSchema.nullable(),
		})
		.strict(),
	/** Items that are in no saved loadout, such as those of an item link. */
	z
		.object({
			kept,
			name: creationNameSchema.optional(),
			payload: loadoutContract.payload,
		})
		.strict(),
]);
export type Wear = z.infer<typeof wearSchema>;

export const wearClass = (wear: Wear) =>
	"payload" in wear ? wear.payload.class : wear.class;

/** `PUT /api/tf2/creations/loadouts/active/presets/:preset/wear` body. */
export const wearOnPresetSchema = z
	.object({
		wears: z
			.array(wearSchema)
			.min(1)
			.max(TF_CLASSES.length)
			.refine(
				(wears) => new Set(wears.map(wearClass)).size === wears.length,
				"Each class can change only once."
			),
	})
	.strict();
