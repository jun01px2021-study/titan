// Legend loot (#863): what a legend drops when it is beaten (the shared pool
// emptied) and when a server kills its robot. Rolled by the API from a table
// per legend (apps/server/src/services/legends/loot-roll.ts); every drop is an
// existing kind: credits, gems, a trading card, a crate or a titan item.
// Mounted at /api/legends/loot (routes/legends-loot.ts).
import { z } from "zod";

import { steamId64Schema } from "./tf2-shared/ids";

/** A beaten legend pays everyone with at least this much damage on it... */
export const LEGEND_LOOT_MIN_DAMAGE = 1000;
/** ...or this share of its pool, when that is more (a bigger legend asks more). */
export const LEGEND_LOOT_MIN_SHARE = 0.0002;
/** A killed robot pays everyone who dealt at least this much to that robot... */
export const LEGEND_LIFE_MIN_DAMAGE = 150;
/** ...or this share of the robot's health, when that is more. */
export const LEGEND_LIFE_MIN_SHARE = 0.05;
/** Robot drops one player can get from one legend per UTC day (respawns can't be farmed). */
export const LEGEND_LIFE_DROPS_PER_DAY = 3;

/** Later legends pay more credits and gems: I x1, II x1.25, up to VII x2.5. */
const LEGEND_LOOT_SLOT_BONUS = 0.25;
export const legendLootMultiplier = (slot: number): number =>
	1 + (Math.max(1, slot) - 1) * LEGEND_LOOT_SLOT_BONUS;

/**
 * What a place on the damage board gets when a legend falls (#1779). Credits
 * are in cents, legend I amounts. The one table for the payout, the site and
 * the docs.
 */
export interface LegendLootPlace {
	/** Rarity of the sure crate. */
	crate: "Epic" | "Legendary" | "Rare" | null;
	/** Sure credits, before the legend's multiplier. */
	credits: number;
	from: number;
	/** One roll is an item of at least this rarity. */
	itemAtLeast: "Epic" | "Rare" | null;
	/** Extra rolls, never credits or gems for a named place. */
	rolls: number;
	/** Last place of the row; null for everyone after it. */
	to: number | null;
}

export const LEGEND_LOOT_PLACES = [
	{
		crate: "Legendary",
		credits: 50_000,
		from: 1,
		itemAtLeast: "Epic",
		rolls: 3,
		to: 1,
	},
	{
		crate: "Epic",
		credits: 30_000,
		from: 2,
		itemAtLeast: "Rare",
		rolls: 2,
		to: 3,
	},
	{
		crate: "Rare",
		credits: 15_000,
		from: 4,
		itemAtLeast: null,
		rolls: 2,
		to: 10,
	},
] as const satisfies readonly LegendLootPlace[];

/** Everyone else over the floor: $10, plus $1 per 5,000 damage, up to $75. */
export const LEGEND_LOOT_REST = {
	credits: 1000,
	creditsMax: 7500,
	creditsPerStep: 100,
	damageStep: 5000,
	rolls: 1,
} as const;

/** Credits (cents) on top for the player who lands the final blow. */
export const LEGEND_LOOT_FINAL_BLOW = 10_000;

/** The row of a damage place; null for everyone after the last named place. */
export const legendLootPlace = (rank: number): LegendLootPlace | null =>
	LEGEND_LOOT_PLACES.find((p) => rank >= p.from && rank <= p.to) ?? null;

/**
 * Sure credits (cents) when the legend in `slot` falls, by place and damage,
 * without the final blow.
 */
export function legendLootCredits(
	slot: number,
	rank: number,
	damage: number
): number {
	const rest = LEGEND_LOOT_REST;
	const base =
		legendLootPlace(rank)?.credits ??
		Math.min(
			rest.creditsMax,
			rest.credits +
				Math.floor(Math.max(0, damage) / rest.damageStep) * rest.creditsPerStep
		);
	return Math.round(base * legendLootMultiplier(slot));
}

export const LEGEND_LOOT_KINDS = [
	"credits",
	"gems",
	"card",
	"crate",
	"item",
] as const;
export type LegendLootKind = (typeof LEGEND_LOOT_KINDS)[number];

/** `defeat`: the legend was beaten; `robot`: a server killed its robot. */
export const LEGEND_LOOT_MOMENTS = ["defeat", "robot"] as const;
export type LegendLootMoment = (typeof LEGEND_LOOT_MOMENTS)[number];

/** Smallest damage that earns loot when a legend falls. */
export const legendLootFloor = (maxHealth: number): number =>
	Math.max(
		LEGEND_LOOT_MIN_DAMAGE,
		Math.ceil(maxHealth * LEGEND_LOOT_MIN_SHARE)
	);

/** Smallest damage to one robot that earns a robot drop. */
export const legendLifeFloor = (robotHealth: number): number =>
	Math.max(
		LEGEND_LIFE_MIN_DAMAGE,
		Math.ceil(robotHealth * LEGEND_LIFE_MIN_SHARE)
	);

/** One drop, styled for chat and the site. */
export const legendLootDropSchema = z.object({
	/** Credits (dollars, 2 decimals) or gems; null for an item. */
	amount: z.number().nullable(),
	/** Rarity colour "rgb(r g b)" (the site) and "RRGGBB" (game chat). */
	color: z.string(),
	hex: z.string(),
	/** StoreItem id of an item, a card or a crate; null for currency. */
	itemId: z.string().nullable(),
	kind: z.enum(LEGEND_LOOT_KINDS),
	/** Plain name ("$2.50", "Rare Crate"). */
	name: z.string(),
	/** Item rarity; null for currency. */
	quality: z.string().nullable(),
});
export type LegendLootDrop = z.infer<typeof legendLootDropSchema>;

/** One player's loot of one moment. */
export const legendLootRowSchema = z.object({
	at: z.string(),
	damage: z.number().int(),
	drops: z.array(legendLootDropSchema),
	moment: z.enum(LEGEND_LOOT_MOMENTS),
	/** Damage rank among the players paid at that moment (1 = top hitter). */
	rank: z.number().int(),
});

export const legendLootPlayerSchema = z.object({
	avatar: z.string(),
	name: z.string(),
	/** Null for a player whose inventory is private. */
	steamId: z.string().nullable(),
});

/** `GET /api/legends/loot/:slot`: the boss page's loot. */
export const legendBossLootSchema = z.object({
	beaten: z.boolean(),
	/** Players paid when it fell (0 while it stands or is still paying). */
	defeatPlayers: z.number().int(),
	/** Damage needed for the defeat loot. */
	minDamage: z.number().int(),
	name: z.string(),
	/** Newest first, at most 100 (defeat and robot drops). */
	rows: z.array(legendLootRowSchema.extend({ player: legendLootPlayerSchema })),
	slot: z.number().int(),
});
export type LegendBossLoot = z.infer<typeof legendBossLootSchema>;

/** `GET /api/legends/loot/players/:steamId`: a profile's legend loot. */
export const legendPlayerLootSchema = z.object({
	/** True when the player hides their inventory (rows are then empty). */
	hidden: z.boolean(),
	/** Newest first, at most 100. */
	rows: z.array(
		legendLootRowSchema.extend({
			legend: z.object({
				name: z.string(),
				season: z.number().int(),
				slot: z.number().int(),
			}),
		})
	),
	steamId: z.string(),
});
export type LegendPlayerLoot = z.infer<typeof legendPlayerLootSchema>;

export const legendLootPlayerParamSchema = z.object({
	steamId: steamId64Schema,
});
