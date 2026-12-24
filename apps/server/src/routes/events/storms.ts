// GET /api/events/storms (#1973): the network Overcharge Storm on now and the
// ones of the next 24 hours, the same for every visitor. Staff change them at
// /api/admin/storms (../admin/storms.ts).
import { stormsAnswerSchema } from "@hype/contracts/overcharge-storm";
import { Hono } from "hono";

import { type AppEnv, cacheFor } from "../../lib/http";
import { describe } from "../../lib/route-meta";
import { stormsAnswer } from "../../services/storms/storms";

export const stormRoutes = new Hono<AppEnv>().get(
	"/",
	describe({
		response: stormsAnswerSchema,
		summary: "The Overcharge Storm on now and those of the next 24 hours",
	}),
	async (c) => {
		cacheFor(c, 5);
		return c.json(await stormsAnswer());
	}
);
