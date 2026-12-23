// Staff removing a trade rating (#1695, services/market/trade-ratings.ts).
// Mounted at /api/admin by ../admin.ts; the reason goes in the staff log.
//
//   POST /trade-ratings/:id/remove   mod   take a rating out of the score
import { staffReasonSchema } from "@hype/contracts/admin";
import { tradeRatingDoneSchema } from "@hype/contracts/trade-reputation";
import { Hono } from "hono";

import { type AppEnv, rateLimit, requireRole, validate } from "../../lib/http";
import { idempotent } from "../../lib/idempotency";
import { describe } from "../../lib/route-meta";
import { removeTradeRating } from "../../services/market/trade-ratings";
import { actorOf, idParam } from "./shared";

export const tradeRatingRoutes = new Hono<AppEnv>().post(
	"/trade-ratings/:id/remove",
	describe({
		errors: [
			{ code: "FORBIDDEN", status: 403 },
			{ code: "RATING_NOT_FOUND", status: 404 },
		],
		response: tradeRatingDoneSchema,
		summary: "Remove a trade rating from a player's reputation",
	}),
	requireRole("mod"),
	rateLimit({ key: "admin.trade-rating", max: 30, windowMs: 60_000 }),
	idempotent(),
	validate("param", idParam),
	validate("json", staffReasonSchema),
	async (c) => {
		await removeTradeRating(
			actorOf(c),
			c.req.valid("param").id,
			c.req.valid("json").reason
		);
		return c.json({ ok: true as const });
	}
);
