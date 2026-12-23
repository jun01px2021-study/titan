// The loadouts a player wears on Titan's servers (#1726): one of their own
// saved loadouts per class, for free and for looks only. Nothing here is a
// Titan item. A class without one wears the player's own Steam items.

import { z } from "zod";

import { creationNameSchema, slugSchema, tfClassSchema } from "./common";

export const activeLoadoutSchema = z.object({
	class: tfClassSchema,
	name: creationNameSchema,
	slug: slugSchema,
});
export type ActiveLoadout = z.infer<typeof activeLoadoutSchema>;

/** `GET`, `PUT` and `DELETE /api/tf2/creations/loadouts/active` answer this. */
export const activeLoadoutsSchema = z.object({
	active: z.array(activeLoadoutSchema),
	/** False while staff have loadouts switched off on every server. */
	enabled: z.boolean(),
});
export type ActiveLoadouts = z.infer<typeof activeLoadoutsSchema>;

/** The loadout to wear, one of the player's own; its class comes with it. */
export const useLoadoutSchema = z.object({ slug: slugSchema }).strict();
