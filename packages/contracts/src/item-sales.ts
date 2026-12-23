// How well an item sells and how many exist (#1631): on the shop's item
// window, the item card and the catalog page. Counts only: no buyers and no
// money totals.
import { z } from "zod";

/** Days of the sales chart, today included. */
export const ITEM_SALES_DAYS = 30;

/** A shop tile says "sold this week" from this many copies on. */
export const TILE_SOLD_MIN = 10;

export const itemSalesSchema = z.object({
	/** Sales between players on the Marketplace, null when there are none. */
	market: z
		.object({
			/** Price of the last sale (credits, cents). */
			lastPrice: z.number(),
			lastSoldAt: z.string(),
			sold: z.number(),
		})
		.nullable(),
	/** Copies players paid for in the shop, null when none was sold. */
	shop: z
		.object({
			/** Copies per UTC day, oldest first, up to today, with the empty days. */
			days: z.array(z.object({ day: z.string(), sold: z.number() })),
			/** The first order that was counted. */
			since: z.string(),
			total: z.number(),
			/** Copies sold in the last 7 days. */
			week: z.number(),
		})
		.nullable(),
});
export type ItemSales = z.infer<typeof itemSalesSchema>;

/** Copies in players' backpacks and the players who hold them. */
export const itemCirculationSchema = z.object({
	copies: z.number(),
	owners: z.number(),
});

/** GET /api/items/catalog/:ref/numbers */
export const itemNumbersSchema = z.object({
	circulation: itemCirculationSchema,
	sales: itemSalesSchema,
});
export type ItemNumbers = z.infer<typeof itemNumbersSchema>;
