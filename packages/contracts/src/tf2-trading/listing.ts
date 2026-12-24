// Outpost-style trade listings: items the trader has (from their own
// backpack) for items they want, each with a quantity (keys and metal are
// items too), or for offers.

import { z } from "zod";

import { AUTO_BUMP_STATES, OUTPOST_MAX_OPEN } from "../outpost-limits";
import { itemSpecSchema } from "./item-spec";
import { assetIdSchema, describedItemSchema, ownedItemSchema } from "./items";
import {
	noteSchema,
	postBrowseShape,
	postSchema,
	tradeTextSchema,
} from "./posts";
import { cursorPageSchema, searchParamsSchema } from "./query";
import { tradeOfferUrlSchema } from "./steam";

export const MAX_LISTING_HAVES = 20;
export const MAX_LISTING_WANTS = 20;
export const MAX_OFFERS_TEXT = 80;
/** The most of one item a want may ask for, as in 100,000 keys. */
export const MAX_WANT_QUANTITY = 100_000;
/** Live listings one trader may have at once (more with Titan+: ../outpost-limits). */
export const MAX_LIVE_LISTINGS = OUTPOST_MAX_OPEN;

const offersWant = z.strictObject({
	kind: z.literal("offers"),
	/** What kind of offers, as in "any craft hat" or "offers". */
	text: tradeTextSchema(MAX_OFFERS_TEXT, 1),
});
const wantQuantitySchema = z.number().int().min(1).max(MAX_WANT_QUANTITY);

/**
 * item: so many of a catalog item, by spec (keys and metal too: 3 Refined
 * Metal, 2 Mann Co. Supply Crate Keys); offers: free text.
 */
export const WANT_KINDS = ["item", "offers"] as const;

export const wantInputSchema = z.discriminatedUnion("kind", [
	z.strictObject({
		kind: z.literal("item"),
		/** How many; one when left out. */
		quantity: wantQuantitySchema.optional(),
		spec: itemSpecSchema,
	}),
	offersWant,
]);
export type WantInput = z.infer<typeof wantInputSchema>;

export const wantSchema = z.discriminatedUnion("kind", [
	z.object({
		item: describedItemSchema,
		kind: z.literal("item"),
		quantity: wantQuantitySchema,
	}),
	offersWant,
]);
export type Want = z.infer<typeof wantSchema>;

const havesSchema = z
	.array(assetIdSchema)
	.min(1)
	.max(MAX_LISTING_HAVES)
	.refine((ids) => new Set(ids).size === ids.length, "Duplicate asset id");

export const listingInputSchema = z.strictObject({
	haves: havesSchema,
	note: noteSchema.optional(),
	/** False keeps the new listing out of the activity feed (#1369). */
	shareToFeed: z.boolean().optional(),
	tradeOfferUrl: tradeOfferUrlSchema,
	wants: z.array(wantInputSchema).min(1).max(MAX_LISTING_WANTS),
});
export type ListingInput = z.infer<typeof listingInputSchema>;

export const listingUpdateSchema = listingInputSchema
	.omit({ shareToFeed: true })
	.partial()
	.refine((update) => Object.keys(update).length > 0, "Nothing to update");
export type ListingUpdate = z.infer<typeof listingUpdateSchema>;

export const listingSchema = postSchema.extend({
	/** Auto-bump, for the owner of a live listing only; absent when it is off. */
	autoBump: z.enum(AUTO_BUMP_STATES).optional(),
	haves: z.array(ownedItemSchema),
	tradeOfferUrl: z.string(),
	wants: z.array(wantSchema),
});
export type Listing = z.infer<typeof listingSchema>;

/** `GET /listings/usage`: the caller's live listings against their limit. */
export const listingUsageSchema = z.object({
	maxOpen: z.number().int(),
	open: z.number().int(),
	/** The caller has Titan+ now: the higher limit, and auto-bump. */
	plus: z.boolean(),
});
export type ListingUsage = z.infer<typeof listingUsageSchema>;

/**
 * Which side of a listing the item filter looks at, as the Outpost search
 * did: have (default) finds listings offering a matching item, want finds
 * listings that would take such an item, any finds either.
 */
export const LISTING_SIDES = ["have", "want", "any"] as const;
export type ListingSide = (typeof LISTING_SIDES)[number];

export const listingBrowseSchema = searchParamsSchema({
	...postBrowseShape,
	side: z.enum(LISTING_SIDES).optional(),
});
export type ListingBrowse = z.infer<typeof listingBrowseSchema>;

export const listingPageSchema = cursorPageSchema(listingSchema);
export type ListingPage = z.infer<typeof listingPageSchema>;
