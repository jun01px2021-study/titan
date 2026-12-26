// Whether players get in, stay and come back (titantf/titan#2091), for
// admins. Mounted at /api/admin by ../admin.ts.
//
//   GET /retention?days=30|90|365&server=&mode=&map=&launcher=   admin
//       totals a day for new and returning players, referrals a week
import {
	playerReturnQuerySchema,
	playerReturnSchema,
} from "@hype/contracts/player-return";
import { Hono } from "hono";

import { type AppEnv, requireRole, validate } from "../../lib/http";
import { describe } from "../../lib/route-meta";
import { playerReturn } from "../../services/player-return/read";

export const playerReturnAdminRoutes = new Hono<AppEnv>().get(
	"/retention",
	describe({
		response: playerReturnSchema,
		summary: "How many players get in, stay and come back per day",
	}),
	requireRole("admin"),
	validate("query", playerReturnQuerySchema),
	async (c) => c.json(await playerReturn(c.req.valid("query")))
);
