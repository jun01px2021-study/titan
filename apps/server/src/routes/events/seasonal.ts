// GET /api/events/seasonal (titantf/titan#144): Titan's big official events,
// current, upcoming and past, the same for every visitor. Staff write them at
// /api/admin/seasonal-events (../admin/seasonal-events.ts).
import { seasonalEventsSchema } from "@hype/contracts/seasonal-events";
import { Hono } from "hono";

import { type AppEnv, cacheFor } from "../../lib/http";
import { describe } from "../../lib/route-meta";
import { listSeasonalEvents } from "../../services/events/seasonal";

export const seasonalEventRoutes = new Hono<AppEnv>().get(
	"/",
	describe({
		response: seasonalEventsSchema,
		summary: "Titan's seasonal events: current, upcoming and past",
	}),
	async (c) => {
		cacheFor(c, 60);
		return c.json({ items: await listSeasonalEvents() });
	}
);
