// A whole preset of the loadout page in one shared link (#2031): what each
// class wore when the player pressed Share. It is a copy: what they wear later
// does not change it. TF2 items only, never a Titan item or a weapon kept from
// MvM.

import { z } from "zod";

import { TF_CLASSES } from "./common";
import { type CreationTypes, defineCreationContract } from "./creation";
import { loadoutContract } from "./loadout";

export const presetContract = defineCreationContract({
	body: {},
	filters: {},
	kind: "preset",
	limits: {
		maxPerOwner: 200,
		maxRequestBytes: TF_CLASSES.length * loadoutContract.limits.maxRequestBytes,
	},
	path: "presets",
	preview: {
		/** One loadout per class that had one. */
		loadouts: z
			.array(loadoutContract.payload)
			.min(1)
			.max(TF_CLASSES.length)
			.refine(
				(loadouts) =>
					new Set(loadouts.map((loadout) => loadout.class)).size ===
					loadouts.length,
				"Each class can be in a preset only once."
			),
		schemaVersion: z.literal(1),
	},
});

export type SharedPreset = CreationTypes<typeof presetContract>;
