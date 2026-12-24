/**
 * GET /api/inventory/places/:itemId: where an item is on the site, for the
 * links of the item popover and the item window (#1619). What everyone sees
 * (the shop, the market) and the viewer's own part (copies, collection book).
 */
import { z } from "zod";

import { howToGetSchema } from "./item-catalog-schemas";
import { unusualEffectSchema } from "./unusual-schemas";

/** Copies of an item that have the same Unusual effect (#1724). */
const unusualCopiesSchema = z.object({
	count: z.number().int(),
	effect: unusualEffectSchema,
});
export type UnusualCopies = z.infer<typeof unusualCopiesSchema>;

export const itemPlacesSchema = z.object({
	/**
	 * The viewer's collection book. Null when signed out, and for an item the
	 * book has no place for.
	 */
	book: z
		.object({
			/** The item is in the viewer's book already. */
			collected: z.boolean(),
			/**
			 * The copy asked for, when it is the viewer's and can go in the book
			 * now: `POST /api/inventory/items/:id/slot`.
			 */
			copyId: z.string().nullable(),
			/** XP for adding it, before any XP boost; 0 when it paid before (#1821). */
			xp: z.number().int(),
		})
		.nullable(),
	/** How to get it (#1622); null for an item the catalog does not list. */
	howToGet: howToGetSchema.nullable(),
	itemId: z.string(),
	/** Null when the item can never be on the Marketplace. */
	market: z
		.object({
			/** Copies for sale now. */
			listed: z.number().int(),
			/** The cheapest of them, in cents; null when none is for sale. */
			lowest: z.number().int().nullable(),
		})
		.nullable(),
	/** The viewer's copies (0 when signed out). */
	owned: z.number().int(),
	/** The shop page that opens this item; null when it is not for sale. */
	shop: z.string().nullable(),
	/** Which of the viewer's copies are Unusual, by effect; absent for none. */
	unusual: z.array(unusualCopiesSchema).optional(),
});
export type ItemPlaces = z.infer<typeof itemPlacesSchema>;
