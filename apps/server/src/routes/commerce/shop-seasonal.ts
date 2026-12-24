// The Seasonal section of the shop (#312), beside the other shop pages.
import { shopSeasonalSchema } from "@hype/contracts/shop-seasonal";
import { Hono } from "hono";

import { type AppEnv, cacheFor } from "../../lib/http";
import { describe } from "../../lib/route-meta";
import { getSeasonal } from "../../services/commerce/seasonal";

/** Seconds an answer is reused, never past the end of a sale in it. */
const REUSE_SECONDS = 30;

export const shopSeasonalRoutes = new Hono<AppEnv>()
	/** GET /shop/seasonal: items on sale until a set moment. */
	.get(
		"/shop/seasonal",
		describe({
			response: shopSeasonalSchema,
			summary:
				"The Seasonal section of the shop: items on sale until a set moment, empty when there are none",
			tags: ["commerce"],
		}),
		async (c) => {
			const { seasonal, secondsLeft } = await getSeasonal();
			cacheFor(c, Math.min(REUSE_SECONDS, secondsLeft), {
				staleWhileRevalidate: 0,
			});
			return c.json(seasonal);
		}
	);
