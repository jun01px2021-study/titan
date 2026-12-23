// What a key trades for in refined metal, for the launcher's price card
// (#844). Public, on the catalog's rate limit. Reads a stored price: nobody
// here waits for backpack.tf. Mounted at /api/tf2/trading/key-price.
//
//   GET /   the key's price and where its listings are

import { keyPriceSchema } from "@hype/contracts/tf2-trading/key-price";
import { Hono } from "hono";

import { type AppEnv, cacheFor, validate } from "../../lib/http";
import { describe } from "../../lib/route-meta";
import { keyPrice } from "../../services/tf2/prices/key-price";
import { catalogLimit, noQuery } from "./shared";

const CACHE_SECONDS = 300;

export const keyPriceRoutes = new Hono<AppEnv>().get(
	"/",
	describe({
		response: keyPriceSchema,
		summary: "What a key trades for in refined metal",
	}),
	catalogLimit,
	validate("query", noQuery),
	async (c) => {
		cacheFor(c, CACHE_SECONDS);
		return c.json(await keyPrice());
	}
);
