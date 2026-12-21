// What a chest can give, before it is opened (#125). Public: a chest
// definition's pools are the same for every player, and the in-game inspect
// menu can read them without a session.
import { chestContentsSchema } from "@hype/contracts/chest-contents";
import { Hono } from "hono";

import { type AppEnv, rateLimit, validate } from "../../lib/http";
import { describe } from "../../lib/route-meta";
import { chestContents } from "../../services/inventory/chest-contents";
import { idParam } from "./shared";

export const chestContentsRoutes = new Hono<AppEnv>()
	/**
	 * GET /api/inventory/chests/contents/:id (`:id`: the chest's item id): every
	 * item the chest can give with its rarity and chance, from the same pool the
	 * opening draws from.
	 */
	.get(
		"/chests/contents/:id",
		describe({
			errors: [
				{ code: "ITEM_NOT_FOUND", status: 404 },
				{ code: "NOT_A_CHEST", status: 400 },
			],
			response: chestContentsSchema,
			summary: "What a chest can give, with rarity and chance",
			tags: ["inventory"],
		}),
		rateLimit({ key: "inventory.chests.contents", max: 60, windowMs: 60_000 }),
		validate("param", idParam),
		async (c) => c.json(await chestContents(c.req.valid("param").id))
	);
