// The answers of the upgrade routes (#298, #265): what one of your copies can
// be enchanted into and combined with, and the result of both.
// apps/server/src/routes/inventory/upgrade.ts. The rules are in ./item-upgrades.
import { z } from "zod";

import { itemDefSchema } from "./inventory-schemas";
import { COMBINE_MAX } from "./item-upgrades";

const progress = {
	level: z.number().int(),
	/** XP inside the level. */
	xp: z.number().int(),
};

/** Why an upgrade is closed for this copy now, in a sentence for its owner. */
const closed = z.string().nullable();

export const enchantViewSchema = z.object({
	/** Chance that it works, in percent. */
	chance: z.number(),
	closed,
	/** Credits (cents) of one try. */
	cost: z.number().int(),
	from: z.string(),
	to: z.string(),
});
export type EnchantView = z.infer<typeof enchantViewSchema>;

export const duplicateSchema = z.object({
	...progress,
	/** XP it gives when it goes in. */
	gives: z.number().int(),
	id: z.string(),
	serial: z.number().nullable(),
});
export type Duplicate = z.infer<typeof duplicateSchema>;

export const combineViewSchema = z.object({
	...progress,
	closed,
	/** Your other copies of the item that can go in, lowest level first. */
	duplicates: z.array(duplicateSchema),
});
export type CombineView = z.infer<typeof combineViewSchema>;

/** GET /api/inventory/items/:id/upgrades. Null: not for an item like this. */
export const itemUpgradesSchema = z.object({
	combine: combineViewSchema.nullable(),
	enchant: enchantViewSchema.nullable(),
});
export type ItemUpgrades = z.infer<typeof itemUpgradesSchema>;

/** POST /api/inventory/items/:id/enchant: the price the player agreed to. */
export const enchantBodySchema = z.object({
	cost: z.number().int().positive(),
});

export const enchantResultSchema = z.object({
	/** Credits (cents) left. */
	balance: z.number(),
	/** The item the copy is now: the old one when it failed. */
	item: itemDefSchema,
	message: z.string(),
	worked: z.boolean(),
});
export type EnchantResult = z.infer<typeof enchantResultSchema>;

/** POST /api/inventory/items/:id/combine: the copies that go in. */
export const combineBodySchema = z.object({
	copies: z
		.array(z.string().regex(/^[a-f\d]{24}$/i))
		.min(1)
		.max(COMBINE_MAX)
		.refine((ids) => new Set(ids).size === ids.length),
});

export const combineResultSchema = z.object({
	...progress,
	message: z.string(),
	/** Copies that went in. */
	used: z.number().int(),
});
export type CombineResult = z.infer<typeof combineResultSchema>;

/** Refused: the price or an item changed since the page was loaded. */
export const UPGRADE_CHANGED = "UPGRADE_CHANGED";
