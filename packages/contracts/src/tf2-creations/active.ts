// The loadouts a player wears on Titan's servers (#1726): one of their own
// saved loadouts per class and loadout preset, for free and for looks only.
// Nothing here is a Titan item. A class without one wears the player's own
// Steam items.

import { z } from "zod";

import {
	creationNameSchema,
	slugSchema,
	tfClassSchema,
	visibilitySchema,
} from "./common";
import { loadoutContract } from "./loadout";
import { randomSlotSchema } from "./random";

export const activeLoadoutSchema = z.object({
	class: tfClassSchema,
	name: creationNameSchema,
	slug: slugSchema,
});
export type ActiveLoadout = z.infer<typeof activeLoadoutSchema>;

/**
 * `GET`, `PUT` and `DELETE /api/tf2/creations/loadouts/active` answer this:
 * the loadouts of the preset the player uses now.
 */
export const activeLoadoutsSchema = z.object({
	active: z.array(activeLoadoutSchema),
	/** False while staff have loadouts switched off on every server. */
	enabled: z.boolean(),
});
export type ActiveLoadouts = z.infer<typeof activeLoadoutsSchema>;

/** The item a random slot gave the player at their last spawn (#2285): its
 * number in the item picker. */
export const randomNowSchema = randomSlotSchema
	.pick({ place: true, slot: true })
	.extend({
		australium: z.boolean().optional(),
		defindex: z.number().int().min(0),
	});
export type RandomNow = z.infer<typeof randomNowSchema>;

/**
 * A worn loadout with its items, for the loadout page. Picks go into a private
 * working copy; a loadout the player saved changes only when they press Save
 * changes (#2031).
 */
export const presetLoadoutSchema = activeLoadoutSchema.extend({
	/** What the random slots gave last. Left out before the first spawn. */
	now: z.array(randomNowSchema).optional(),
	payload: loadoutContract.payload,
	/** The loadout the player saved these items as, or began with; null while
	 * they saved none. */
	saved: z
		.object({
			/** The class wears other items by now. */
			changed: z.boolean(),
			name: creationNameSchema,
			slug: slugSchema,
			visibility: visibilitySchema,
		})
		.nullable(),
});
export type PresetLoadout = z.infer<typeof presetLoadoutSchema>;

/**
 * `GET` and `PUT …/active/presets/:preset` answer this: what the player wears
 * on each class in that preset. The `PUT` body is one class's items (a
 * loadout payload): saved and worn at once.
 */
export const presetLoadoutsSchema = z.object({
	enabled: z.boolean(),
	loadouts: z.array(presetLoadoutSchema),
});
export type PresetLoadouts = z.infer<typeof presetLoadoutsSchema>;

/**
 * `GET …/active/counts` answers this: what the player's Strange loadout items
 * counted so far on Titan's servers, whatever class or preset wears them
 * (#1911). An item that counted nothing yet is left out.
 */
export const weaponCountsSchema = z.object({
	weapons: z.array(
		z.object({
			/** The item's number in the game: `gameDefindex` of a loadout item. */
			defindex: z.number().int(),
			kills: z.number().int(),
			/** Per Strange Part (../strange-parts.ts), and what a Sapper, a watch or
			 * a hat counts by itself (../strange-counters.ts), by TF2's number. */
			parts: z.array(
				z.object({ count: z.number().int(), type: z.number().int() })
			),
		})
	),
});
export type WeaponCounts = z.infer<typeof weaponCountsSchema>;

/**
 * `GET …/worn` answers this: how many players wear each TF2 item in a loadout,
 * most worn first, for the order of the item picker (#1910). No player is
 * named.
 */
export const wornItemsSchema = z.object({
	items: z.array(
		z.object({
			defindex: z.number().int().min(0),
			players: z.number().int().min(1),
		})
	),
});
export type WornItems = z.infer<typeof wornItemsSchema>;

/** The loadout to wear, one of the player's own; its class comes with it. */
export const useLoadoutSchema = z.object({ slug: slugSchema }).strict();
