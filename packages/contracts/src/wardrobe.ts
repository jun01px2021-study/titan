/**
 * The Wardrobe: response and request schemas of `/api/wardrobe`. The
 * catalogue and its price helpers are zod-free in ./wardrobe-catalog (client
 * bundles import them from there).
 */
import { z } from "zod";

import { WARDROBE_ITEM_ID_MAX, WARDROBE_KINDS } from "./wardrobe-catalog";
import { EFFECT_GROUPS } from "./wardrobe-tf2";

export {
	CREDIT_CENTS_PER_HOUR,
	cleanWardrobe,
	findWardrobeItem,
	formatPlay,
	HOURS,
	KIND_LABEL,
	priceCents,
	progressToward,
	WARDROBE,
	WARDROBE_ACT_KINDS,
	WARDROBE_ITEM_ID_MAX,
	WARDROBE_KINDS,
	type WardrobeItem,
	type WardrobeKind,
	type WardrobeLoadout,
	wardrobeKindOf,
	wardrobeKindsOff,
} from "./wardrobe-catalog";

export const wardrobeItemIdSchema = z.string().min(1).max(WARDROBE_ITEM_ID_MAX);

/** One catalogue entry as the API serves it (price in credit cents). */
export const wardrobeItemSchema = z.object({
	blurb: z.string(),
	/** The classes that can do it; missing for all of them. */
	classes: z.array(z.string()).optional(),
	clip: z.string().nullable(),
	/** What TF2 puts the effect on, for an Unusual effect of its own. */
	group: z.enum(EFFECT_GROUPS).optional(),
	hours: z.number(),
	id: z.string(),
	image: z.string(),
	kind: z.enum(WARDROBE_KINDS),
	name: z.string(),
	priceCents: z.number().int(),
});
export type WardrobeItemDto = z.infer<typeof wardrobeItemSchema>;

/** One entry of the full list, short: there are about a thousand. */
export const wardrobeCatalogItemSchema = wardrobeItemSchema.pick({
	classes: true,
	group: true,
	id: true,
	image: true,
	kind: true,
	name: true,
});
export type WardrobeCatalogItem = z.infer<typeof wardrobeCatalogItemSchema>;

/** `GET /api/wardrobe/catalog`: every item, TF2's own effects, taunts and
 * stances too. */
export const wardrobeCatalogSchema = z.object({
	items: z.array(wardrobeCatalogItemSchema),
});
export type WardrobeCatalog = z.infer<typeof wardrobeCatalogSchema>;

/** What a player wears: one item id per kind, or none. */
export const wardrobeLoadoutSchema = z.object({
	avatar: z.string().optional(),
	stance: z.string().optional(),
	taunt: z.string().optional(),
	unusual: z.string().optional(),
});

/**
 * `GET /api/wardrobe`: the Wardrobe's own items, plus the player's owned item
 * ids, what they wear and their goal when signed in (`owned` is null when
 * signed out). `items` also has each TF2 look among those.
 */
export const wardrobeResponseSchema = z.object({
	creditCentsPerHour: z.number().int(),
	equipped: wardrobeLoadoutSchema,
	goal: z.string().nullable(),
	items: z.array(wardrobeItemSchema),
	owned: z.array(z.string()).nullable(),
});
export type WardrobeResponse = z.infer<typeof wardrobeResponseSchema>;

/** `POST /api/wardrobe/:itemId/unlock` answer. */
export const wardrobeUnlockResultSchema = z.object({
	/** Credit balance (cents) after the unlock. */
	credits: z.number().int(),
	itemId: z.string(),
	priceCents: z.number().int(),
	/** True when this request was already processed (nothing charged again). */
	replayed: z.boolean(),
	unlockId: z.string(),
});
export type WardrobeUnlockResult = z.infer<typeof wardrobeUnlockResultSchema>;

/** `PUT /api/wardrobe/goal` body and answer: the pinned item, or null. */
export const wardrobeGoalSchema = z.object({
	itemId: wardrobeItemIdSchema.nullable(),
});
export type WardrobeGoal = z.infer<typeof wardrobeGoalSchema>;

/** `PUT /api/wardrobe/equip` body: wear `itemId` as `kind`, or take it off (null). */
export const wardrobeEquipSchema = z.object({
	itemId: wardrobeItemIdSchema.nullable(),
	kind: z.enum(WARDROBE_KINDS),
});
export type WardrobeEquip = z.infer<typeof wardrobeEquipSchema>;

/** `PUT /api/wardrobe/equip` answer: all that is worn after the change. */
export const wardrobeEquipResultSchema = z.object({
	equipped: wardrobeLoadoutSchema,
});
export type WardrobeEquipResult = z.infer<typeof wardrobeEquipResultSchema>;
