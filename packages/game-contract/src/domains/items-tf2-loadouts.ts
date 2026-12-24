// Game contract — items domain: TF2 loadouts worn on Titan's servers (#1726).
// The player builds one on /loadout/tf2 and picks it per class; the game
// puts the items on at spawn and resupply. They are looks only and never
// Titan items. Every item carries every field, so the plugin reads no
// optional ones: 0 or false is none, for `quality` and `style` -1.
import { z } from "zod";

import { SteamId64 } from "../common";
import { defineEvent } from "../registry";

/** The most saved loadouts of one class the in-game list shows. */
export const TF2_LOADOUT_LIST_MAX = 50;

/**
 * What a Strange Part counts, by TF2's number (`kill_eater_score_types` of its
 * item schema). Kills on players are 0 and no part: they come with `maps.kills`.
 */
export const ROBOTS_DESTROYED = 39;
/** One `items.loadout.count`: how many rows, and how much one row adds. */
export const LOADOUT_COUNT_ROWS_MAX = 32;
export const LOADOUT_COUNT_ADD_MAX = 1_000_000;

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
	/**
	 * What a Strange weapon counts besides kills, as TF2's Strange Parts: at most
	 * 3, `type` is TF2's number (39 Robots Destroyed) and `count` how many so far (#1911).
	 */
	parts: z.array(z.object({ count: z.number().int(), type: z.number().int() })),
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

export const itemsLoadoutCount = defineEvent({
	class: "progress",
	description:
		"What a player's Strange loadout weapons counted besides kills on players since the last send, as one total per weapon and part (`type`, TF2's number: 39 Robots Destroyed). Sent at most twice a minute and before the session ends, never one event per robot. Parts the site does not count, idle servers and servers that are not Titan's own add nothing; `counted` is what was added.",
	domain: "items",
	emitters: ["titan-tf2loadout"],
	limits: { perPlayerPerMinute: 10 },
	payload: z
		.object({
			counts: z
				.array(
					z.object({
						add: z.number().int().min(1).max(LOADOUT_COUNT_ADD_MAX),
						/** The weapon's item number as the game has it. */
						defindex: z.number().int().min(0).max(1_000_000),
						type: z.number().int().min(1).max(1023),
					})
				)
				.min(1)
				.max(LOADOUT_COUNT_ROWS_MAX),
		})
		.strict(),
	result: z.object({ counted: z.number().int() }),
	type: "items.loadout.count",
});
