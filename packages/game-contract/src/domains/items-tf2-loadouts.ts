// Game contract — items domain: TF2 loadouts worn on Titan's servers (#1726).
// The player builds one on /loadout and picks it per class; the game
// puts the items on at spawn and resupply. They are looks only and never
// Titan items. Every item carries every field, so the plugin reads no
// optional ones: 0 or false is none, for `quality` and `style` -1.
import { z } from "zod";

import { SteamId64 } from "../common";
import { defineEvent } from "../registry";

/** The most saved loadouts of one class the in-game list shows. */
export const TF2_LOADOUT_LIST_MAX = 50;

/** One `items.loadout.count`: how many rows, and how much one row adds. */
export const LOADOUT_COUNT_ROWS_MAX = 32;
export const LOADOUT_COUNT_ADD_MAX = 1_000_000;

const LoadoutClassType = z.number().int().min(1).max(9);
const LoadoutSlug = z.string().regex(/^[0-9A-Za-z]{10}$/);

export const Tf2LoadoutItem = z.object({
	australium: z.boolean(),
	/**
	 * What a Strange item counts by itself, as TF2 has it per item: the main counter
	 * first, that one gives the rank (24 Buildings Sapped on a Sapper, 0 Kills on
	 * most weapons). Empty for any other quality and for what counts nothing (#1911).
	 */
	counters: z.array(
		z.object({ count: z.number().int(), type: z.number().int() })
	),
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
	/** The taunt slot, 1 to 8 (#2014); 0 for anything else. */
	place: z.number().int().min(0).max(8),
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
	/**
	 * The Titan taunt of the slot, by its item's function ("floss"), one the
	 * player has; empty for TF2's own items. `defindex` is then the Kazotsky Kick,
	 * which is done where the taunt can't be shown (#1907).
	 */
	titanTaunt: z.string().max(24),
	/** Unusual effect id. */
	unusual: z.number().int(),
	/** 1 Factory New to 5 Battle Scarred. */
	wear: z.number().int(),
});
export type Tf2LoadoutItem = z.infer<typeof Tf2LoadoutItem>;

/** The slots a player can set to random (#2285). */
const RandomSlotName = z.enum([
	"primary",
	"secondary",
	"melee",
	"pda2",
	"cosmetic",
	"taunt",
]);
/** The number of a random cosmetic (1 to 3) or taunt (1 to 8); 0 for the rest. */
const RandomPlace = z.number().int().min(0).max(8);
/** An item's number in the site's item picker. `defindex` of a gold weapon or a
 * Titan taunt is another one. */
const RandomPick = z.number().int().min(0).max(1_000_000);

/**
 * A slot that gets another item at every spawn (#2285). The game picks: one of
 * `items`, or with `everything` also one of the class's `pools` for this slot.
 */
export const Tf2RandomSlot = z.object({
	/** How many different items it picks from. */
	count: z.number().int(),
	/** The numbers in `pools` count too. An item of `items` that is not gold goes
	 * before the plain one with its number. */
	everything: z.boolean(),
	/** With their look: the player's selection, and of everything what is more
	 * than a plain item. */
	items: z.array(Tf2LoadoutItem.extend({ pick: RandomPick })),
	/** A kept MvM weapon is picked for this slot: it wins. */
	keptWeapon: z.boolean(),
	/** The item to give when nothing can be picked, as its place in the loadout's
	 * `items`; -1: the player's own. */
	normal: z.number().int().min(-1),
	place: RandomPlace,
	slot: RandomSlotName,
});
export type Tf2RandomSlot = z.infer<typeof Tf2RandomSlot>;

/** `GET /players/:id/tf2-loadouts` and `POST /tf2-loadout` answer. */
export const Tf2LoadoutsResponse = z.object({
	/** False: loadouts are off on every server, give nothing. */
	enabled: z.boolean(),
	/** At most one per class; a class without one wears its own items. */
	loadouts: z.array(
		z.object({
			classType: LoadoutClassType,
			/** With the normal item of a random slot. */
			items: z.array(Tf2LoadoutItem),
			name: z.string(),
			/** Everything the class can wear in a slot, by item number: one list for
			 * all slots of a kind, only for those with `everything`. */
			pools: z.array(
				z.object({
					defindexes: z.array(z.number().int()),
					slot: RandomSlotName,
				})
			),
			random: z.array(Tf2RandomSlot),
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
		"What a player's Strange loadout items counted besides kills on players since the last send, as one total per item and kind (`type`, TF2's number: 39 Robots Destroyed, 24 Buildings Sapped). Sent at most twice a minute and before the session ends, never one event per robot. Kinds the site does not count, idle servers and servers that are not Titan's own add nothing; `counted` is what was added.",
	domain: "items",
	emitters: ["titan-tf2loadout"],
	limits: { perPlayerPerMinute: 10 },
	payload: z
		.object({
			counts: z
				.array(
					z.object({
						add: z.number().int().min(1).max(LOADOUT_COUNT_ADD_MAX),
						/** The item's number as the game has it. */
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

/** One entry per slot that can be random: four weapons, three cosmetics, eight taunts. */
const RANDOM_WORN_MAX = 15;

export const itemsLoadoutWorn = defineEvent({
	class: "progress",
	description:
		"What the random slots of a player's TF2 loadout gave them at their last spawn, for the loadout page. Sent after a spawn, at most about every 10 seconds, and only for a loadout with random slots. `pick` is the item's number in the site's item picker. The last one per class is kept.",
	domain: "items",
	emitters: ["titan-tf2loadout"],
	limits: { perPlayerPerMinute: 10 },
	payload: z
		.object({
			classType: LoadoutClassType,
			items: z
				.array(
					z
						.object({
							australium: z.boolean(),
							pick: RandomPick,
							place: RandomPlace,
							slot: RandomSlotName,
						})
						.strict()
				)
				.max(RANDOM_WORN_MAX),
			slug: LoadoutSlug,
		})
		.strict(),
	result: z.object({ saved: z.boolean() }),
	type: "items.loadout.worn",
});
