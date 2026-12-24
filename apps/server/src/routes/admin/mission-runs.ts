// Staff marking a saved MvM run invalid or valid again (#1831,
// services/admin/mission-runs.ts). Mounted at /api/admin by ../admin.ts; the
// reason goes in the staff log.
//
//   POST /mission-runs/:id/valid   mod   { valid, reason }
import { staffReasonSchema } from "@hype/contracts/admin";
import { Hono } from "hono";
import { z } from "zod";

import { type AppEnv, rateLimit, requireRole, validate } from "../../lib/http";
import { idempotent } from "../../lib/idempotency";
import { describe } from "../../lib/route-meta";
import { setRunValid } from "../../services/admin/mission-runs";
import { actorOf, idParam } from "./shared";

const runValidSchema = staffReasonSchema.extend({
	valid: z
		.boolean()
		.describe("false takes the run off the records, true puts it back"),
});

export const missionRunRoutes = new Hono<AppEnv>().post(
	"/mission-runs/:id/valid",
	describe({
		errors: [
			{ code: "FORBIDDEN", status: 403 },
			{ code: "RUN_NOT_FOUND", status: 404 },
			{ code: "RUN_UNCHANGED", status: 409 },
		],
		response: z.object({ ok: z.literal(true) }),
		summary: "Mark an MvM run invalid, or valid again",
	}),
	requireRole("mod"),
	rateLimit({ key: "admin.mission-run", max: 30, windowMs: 60_000 }),
	idempotent(),
	validate("param", idParam),
	validate("json", runValidSchema),
	async (c) => {
		await setRunValid(actorOf(c), c.req.valid("param").id, c.req.valid("json"));
		return c.json({ ok: true as const });
	}
);
