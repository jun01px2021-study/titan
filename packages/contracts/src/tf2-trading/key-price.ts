// What a key trades for in refined metal (#844): the launcher's price card.
// The median of the current backpack.tf listings of a key, read by the
// tf2-item-prices job like any other item's.

import { z } from "zod";

export const keyPriceSchema = z.object({
	/** Null while nobody knows a price, or the last one is too old to show. */
	key: z
		.object({
			/** Listings the median was taken from. */
			listings: z.number().int().min(0),
			/** One key in scrap; nine scrap are one refined metal. */
			scrap: z.number().min(0),
			updatedAt: z.iso.datetime(),
		})
		.nullable(),
	/** Where the listings are, to link beside the price. */
	source: z.object({ name: z.string(), url: z.string() }),
});
export type KeyPrice = z.infer<typeof keyPriceSchema>;
