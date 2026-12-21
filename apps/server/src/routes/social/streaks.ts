// GET /api/social/streaks: who is on a play streak, for the fire on avatars.
import { Hono } from "hono";
import { z } from "zod";

import { type AppEnv, cacheFor } from "../../lib/http";
import { describe } from "../../lib/route-meta";
import { playStreaks } from "../../services/social/play-streaks";

export const streakRoutes = new Hono<AppEnv>().get(
	"/",
	describe({
		response: z.object({ streaks: z.record(z.string(), z.number()) }),
		summary:
			"Play streak in days by SteamID64 (a day played adds one, a missed UTC day takes one off), for every public profile on a streak of 2 days or more",
		tags: ["social"],
	}),
	async (c) => {
		cacheFor(c, 120);
		return c.json(await playStreaks());
	}
);
