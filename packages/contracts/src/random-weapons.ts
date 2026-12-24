/**
 * Weapons with random stats (#1838): found while playing and unboxed from
 * general chests. The server rolls one, once, and saves it as a normal kept
 * weapon. These are the settings of the roller; the stats and the weapons
 * themselves are in apps/server services/inventory/random-weapons.
 *
 * A saved row only holds what staff changed, so every number here can be
 * changed later without touching the ones they did not set.
 */
import { z } from "zod";

/** What a random weapon can be; a better one has more good stats. */
export const RANDOM_WEAPON_TIERS = ["base", "mythic", "exotic"] as const;
export type RandomWeaponTier = (typeof RANDOM_WEAPON_TIERS)[number];

/** The rarities of the general chests, worst to best. */
export const RANDOM_WEAPON_CHESTS = [
	"Common",
	"Uncommon",
	"Rare",
	"Epic",
	"Legendary",
] as const;
export type RandomWeaponChest = (typeof RANDOM_WEAPON_CHESTS)[number];

const percent = z.number().min(0).max(100);

/** Shares of the three tiers. They need not add up to 100: only their ratio counts. */
const tierSharesSchema = z
	.object({
		base: z.number().min(0).max(1000),
		exotic: z.number().min(0).max(1000),
		mythic: z.number().min(0).max(1000),
	})
	.refine((s) => s.base + s.exotic + s.mythic > 0, {
		message: "One tier needs a share above 0",
	});
export type RandomWeaponTierShares = z.infer<typeof tierSharesSchema>;

/** How many good stats a tier has. The special one of an Exotic counts as one of them. */
const goodStatsSchema = z
	.object({
		max: z.number().int().min(1).max(5),
		min: z.number().int().min(1).max(5),
	})
	.refine((n) => n.min <= n.max, { message: "min is above max" });

export const randomWeaponSettingsSchema = z.object({
	/** Chance that a weapon also gets one bad stat. */
	badChancePct: percent,
	chests: z.object({
		/** Chance that opening a general chest gives a random weapon. */
		chancePct: percent,
		enabled: z.boolean(),
		/** Tier shares by the rarity of the chest. */
		tiers: z.object({
			Common: tierSharesSchema,
			Epic: tierSharesSchema,
			Legendary: tierSharesSchema,
			Rare: tierSharesSchema,
			Uncommon: tierSharesSchema,
		}),
	}),
	/** Durability of a fresh weapon. */
	durability: z.number().int().min(1).max(100_000),
	/** Off: no finds and no weapons in chests. The ones players have stay. */
	enabled: z.boolean(),
	finds: z.object({
		/** Active play for one roll, in seconds. */
		blockSeconds: z.number().int().min(60).max(86_400),
		/** Chance that a roll gives a weapon. */
		chancePct: percent,
		enabled: z.boolean(),
		/** Weapons one player can find in a UTC day. */
		perDay: z.number().int().min(0).max(100),
		tiers: tierSharesSchema,
	}),
	goodStats: z.object({
		base: goodStatsSchema,
		exotic: goodStatsSchema,
		mythic: goodStatsSchema,
	}),
	/** Ranges that replace the roller's own, by the key of a stat. */
	ranges: z.record(
		z.string().min(1).max(40),
		z.object({
			best: z.number().min(0).max(100),
			worst: z.number().min(0).max(100),
		})
	),
});
export type RandomWeaponSettings = z.infer<typeof randomWeaponSettingsSchema>;

export const RANDOM_WEAPON_DEFAULTS: RandomWeaponSettings = {
	badChancePct: 50,
	chests: {
		chancePct: 8,
		enabled: true,
		tiers: {
			Common: { base: 95, exotic: 0.5, mythic: 4.5 },
			Epic: { base: 65, exotic: 5, mythic: 30 },
			Legendary: { base: 45, exotic: 10, mythic: 45 },
			Rare: { base: 80, exotic: 2, mythic: 18 },
			Uncommon: { base: 90, exotic: 1, mythic: 9 },
		},
	},
	durability: 400,
	enabled: true,
	finds: {
		blockSeconds: 600,
		chancePct: 15,
		enabled: true,
		perDay: 5,
		tiers: { base: 90, exotic: 1, mythic: 9 },
	},
	goodStats: {
		base: { max: 2, min: 1 },
		exotic: { max: 4, min: 4 },
		mythic: { max: 3, min: 2 },
	},
	ranges: {},
};
