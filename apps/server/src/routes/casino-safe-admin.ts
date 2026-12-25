// Staff side of Break the Safe (#382). Mounted at /api/casino/admin/safe by
// ./casino.ts.
//
//   POST /bonus   admin   { safeId, bonus, reason }   0 takes it off
import {
	safeBonusResultSchema,
	safeBonusSchema,
} from "@hype/contracts/safe-bonus";
import { Hono } from "hono";

import { type AppEnv, rateLimit, requireRole, validate } from "../lib/http";
import { idempotent } from "../lib/idempotency";
import { describe } from "../lib/route-meta";
import { staffActorOf } from "../lib/staff-audit";
import { setSafeBonus } from "../services/casino/safe-bonus";

export const safeAdminRoutes = new Hono<AppEnv>()
	.use(requireRole("admin"))
	.post(
		"/bonus",
		describe({
			errors: [{ code: "SAFE_CHANGED", status: 409 }],
			response: safeBonusResultSchema,
			summary: "Set the one-off bonus on the active safe (audited)",
		}),
		rateLimit({ key: "casino.safe.bonus", max: 20, windowMs: 60_000 }),
		idempotent(),
		validate("json", safeBonusSchema),
		async (c) =>
			c.json(await setSafeBonus(staffActorOf(c), c.req.valid("json")))
	);
