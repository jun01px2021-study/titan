// Game contract — items domain: TF2 loadouts worn on Titan's servers (#1726).
// The player builds one on /loadout/tf2 and picks it per class; the game
// puts the items on at spawn and resupply. They are looks only and never
// Titan items. Every item carries every field, so the plugin reads no
// optional ones: 0 or false is none, for `quality` and `style` -1.
import { z } from "zod";

import { SteamId64 } from "../common";

/** The most saved loadouts of one class the in-game list shows. */
export const TF2_LOADOUT_LIST_MAX = 50;

const LoadoutClassType = z.number().int().min(1).max(9);
const LoadoutSlug = z.string().regex(/^[0-9A-Za-z]{10}$/);

export const Tf2LoadoutItem = z.object({
	australium: z.boolean(),
	defindex: z.number().int(),
	festive: z.boolean(),
	/** A kept MvM weapon is picked for this slot: it wins, leave this item off. */
	keptWeapon: z.boolean(),
	/** Kills with it so far: a Strange weapon's only (#1886). */
	kills: z.number().int(),
	/** 1 Killstreak, 2 Specialized, 3 Professional. */
	killstreak: z.number().int(),
	/** 2002 Fire Horns to 2008 Hypno-Beam. */
	killstreaker: z.number().int(),
	/** The paint on RED, and on BLU when it has a team colour of its own. */
	paint: z.number().int(),
	paint2: z.number().int(),
	/** TF2's number of the chosen quality; none: Unusual with an effect, else Unique. */
	quality: z.number().int(),
	sheen: z.number().int(),
	/** Paint kit id. */
	skin: z.number().int(),
	slot: z.enum([
		"primary",
		"secondary",
		"melee",
		"pda",
		"pda2",
		"building",
		"cosmetic",
		"taunt",
	]),
	/** Halloween spells, as TF2 attributes. */
	spells: z.array(
		z.object({ attribute: z.number().int(), value: z.number().int() })
	),
	style: z.number().int(),
	/** Unusual effect id. */
	unusual: z.number().int(),
	/** 1 Factory New to 5 Battle Scarred. */
	wear: z.number().int(),
});
export type Tf2LoadoutItem = z.infer<typeof Tf2LoadoutItem>;

/** `GET /players/:id/tf2-loadouts` and `POST /tf2-loadout` answer. */
export const Tf2LoadoutsResponse = z.object({
	/** False: loadouts are off on every server, give nothing. */
	enabled: z.boolean(),
	/** At most one per class; a class without one wears its own items. */
	loadouts: z.array(
		z.object({
			classType: LoadoutClassType,
			items: z.array(Tf2LoadoutItem),
			name: z.string(),
			slug: LoadoutSlug,
		})
	),
});
export type Tf2LoadoutsResponse = z.infer<typeof Tf2LoadoutsResponse>;

/** `GET /players/:id/tf2-loadouts/saved` query. */
export const Tf2SavedLoadoutsQuery = z.object({
	classType: z.coerce.number().pipe(LoadoutClassType),
});

/** The player's own loadouts of one class, last edited first. */
export const Tf2SavedLoadoutsResponse = z.object({
	loadouts: z
		.array(
			z.object({ active: z.boolean(), name: z.string(), slug: LoadoutSlug })
		)
		.max(TF2_LOADOUT_LIST_MAX),
});
export type Tf2SavedLoadoutsResponse = z.infer<typeof Tf2SavedLoadoutsResponse>;

/** `POST /tf2-loadout` body; null goes back to the player's own items. */
export const Tf2LoadoutBody = z.object({
	classType: LoadoutClassType,
	slug: LoadoutSlug.nullable(),
	steamId: SteamId64,
});
