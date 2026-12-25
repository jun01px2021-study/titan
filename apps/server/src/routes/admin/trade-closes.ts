// How Outpost posts closed, for staff (admin+). Mounted at /api/admin by
// ../admin.ts.
//
//   GET  /trade-closes?weeks     counts per week by answer, and the "Other" texts
import {
	type CloseStats,
	closeStatsQuerySchema,
	closeStatsSchema,
} from "@hype/contracts/trade-close-schema";
import { Hono } from "hono";

import {
	type AppEnv,
	rateLimit,
	requireAccess,
	validate,
} from "../../lib/http";
import { describe } from "../../lib/route-meta";
import { closeStats } from "../../services/market/close-stats";

export const tradeClosesAdminRoutes = new Hono<AppEnv>().get(
	"/trade-closes",
	describe({
		response: closeStatsSchema,
		summary: "How Outpost posts closed, per week: where they sold, or why",
	}),
	requireAccess("tradeCloses"),
	rateLimit({
		key: "admin.trade-closes",
		max: 60,
		store: "memory",
		windowMs: 60_000,
	}),
	validate("query", closeStatsQuerySchema),
	async (c) => {
		const body: CloseStats = await closeStats(c.req.valid("query").weeks);
		return c.json(body);
	}
);
