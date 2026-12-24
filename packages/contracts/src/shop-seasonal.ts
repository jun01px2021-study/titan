// The Seasonal section of the shop (#312): items staff sell until a set moment.
import { z } from "zod";

import { shopItemSchema } from "./commerce";

/** Its page on the site. */
export const SHOP_SEASONAL_PATH = "/shop/seasonal";

/** GET /api/commerce/shop/seasonal; every item has `saleRules.endsAt`. */
export const shopSeasonalSchema = z.object({
	/** On sale now, the first to end on top. Empty: there is no section. */
	items: z.array(shopItemSchema),
	/** The server's time, for the time left. */
	now: z.string(),
});
export type ShopSeasonal = z.infer<typeof shopSeasonalSchema>;
