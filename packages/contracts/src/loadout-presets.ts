// The loadout presets A to H of a player: every slot of the Titan loadout,
// the MvM weapon picks and the TF2 loadout they wear are kept per preset.
import { z } from "zod";

/** A to H, by their number: 0 to 7. */
export const LOADOUT_PRESETS = 8;

export const presetLetter = (preset: number): string =>
	String.fromCharCode(65 + preset);

/** A preset in a path or a body. */
export const loadoutPresetSchema = z.coerce
	.number()
	.int()
	.min(0)
	.max(LOADOUT_PRESETS - 1);

/** `PUT /api/inventory/loadout/servers/:serverId` (#169): null is the current preset again. */
export const setServerPresetBodySchema = z.object({
	preset: z
		.number()
		.int()
		.min(0)
		.max(LOADOUT_PRESETS - 1)
		.nullable(),
});

export const setServerPresetResponseSchema = setServerPresetBodySchema.extend({
	serverId: z.string(),
});
export type SetServerPresetResponse = z.infer<
	typeof setServerPresetResponseSchema
>;
