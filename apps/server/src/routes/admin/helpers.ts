// Players at the top Helper levels (/admin/helpers, #178), as candidates staff
// can talk to, and who thanked each of them. Mounted at /api/admin by
// ../admin.ts. Reads only: no role is given here.
//
//   GET    /helpers      mod  the candidates, most thanked first
//   GET    /helpers/:id  mod  who thanked one player, newest first
import {
	helperCandidatesSchema,
	helperThankersSchema,
} from "@hype/contracts/helpers";
import { Hono } from "hono";

import { type AppEnv, requireRole, validate } from "../../lib/http";
import { describe } from "../../lib/route-meta";
import {
	helperCandidates,
	helperThankers,
} from "../../services/helpers/candidates";
import { idParam } from "./shared";

export const helperAdminRoutes = new Hono<AppEnv>()
	.get(
		"/helpers",
		describe({
			response: helperCandidatesSchema,
			summary: "Players at the top helper levels, most thanked first",
		}),
		requireRole("mod"),
		async (c) => c.json(await helperCandidates())
	)
	.get(
		"/helpers/:id",
		describe({
			response: helperThankersSchema,
			summary: "The newcomers who thanked a player, newest first",
		}),
		requireRole("mod"),
		validate("param", idParam),
		async (c) => c.json(await helperThankers(c.req.valid("param").id))
	);
