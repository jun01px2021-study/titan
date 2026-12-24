// What ads and sponsors bring in (titantf/titan#953), for admins. Mounted at
// /api/admin by ../admin.ts.
//
//   GET    /ad-earnings?days=7|30|90  admin  shown, opened and earned a day
//   PUT    /ad-earnings/figures       admin  one day of a network's report;
//                                            the same day again replaces it
//   DELETE /ad-earnings/figures/:id   admin  take a wrong figure out
import {
	adEarningsQuerySchema,
	adEarningsSchema,
	adFigureInputSchema,
	adFigureSchema,
} from "@hype/contracts/ad-earnings";
import { Hono } from "hono";

import { type AppEnv, rateLimit, requireRole, validate } from "../../lib/http";
import { idempotent } from "../../lib/idempotency";
import { describe } from "../../lib/route-meta";
import {
	adEarnings,
	removeAdFigure,
	saveAdFigure,
} from "../../services/ads/earnings";
import { actorOf, idParam } from "./shared";

const writeLimit = rateLimit({
	key: "admin.ad-earnings.write",
	max: 60,
	store: "memory",
	windowMs: 60_000,
});

const missing = [{ code: "NOT_FOUND", status: 404 }] as const;

export const adEarningsAdminRoutes = new Hono<AppEnv>()
	.get(
		"/ad-earnings",
		describe({
			response: adEarningsSchema,
			summary: "What ads and sponsors showed and earned per day",
		}),
		requireRole("admin"),
		validate("query", adEarningsQuerySchema),
		async (c) => c.json(await adEarnings(c.req.valid("query").days))
	)
	.put(
		"/ad-earnings/figures",
		describe({
			errors: [...missing],
			response: adFigureSchema,
			summary: "Write down one day of an ad network's report",
		}),
		requireRole("admin"),
		writeLimit,
		idempotent(),
		validate("json", adFigureInputSchema),
		async (c) => c.json(await saveAdFigure(actorOf(c), c.req.valid("json")))
	)
	.delete(
		"/ad-earnings/figures/:id",
		describe({
			errors: [...missing],
			response: adFigureSchema,
			summary: "Remove a figure from an ad network's report",
		}),
		requireRole("admin"),
		writeLimit,
		idempotent(),
		validate("param", idParam),
		async (c) =>
			c.json(await removeAdFigure(actorOf(c), c.req.valid("param").id))
	);
