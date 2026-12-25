// The Maniac title numbers (#779), mounted at /api/titles/admin/maniacs by
// ./titles.ts, which lets admins only through.
//
//   GET /   the numbers, and what they would give today
//   PUT /   change them { ...numbers, reason }; logged
//
// The titles move at the next daily run (jobs/pkg-core.ts, 00:20 UTC).
import {
	maniacAdminSchema,
	maniacSettingsInputSchema,
} from "@hype/contracts/maniac";
import { Hono } from "hono";

import { type AppEnv, validate } from "../lib/http";
import { idempotent } from "../lib/idempotency";
import { describe } from "../lib/route-meta";
import { staffActorOf } from "../lib/staff-audit";
import { maniacAdminView } from "../services/titles/maniac";
import { saveManiacSettings } from "../services/titles/maniac-settings";

const TAGS = ["titles"];

export const maniacAdminRoutes = new Hono<AppEnv>()
	/** GET /api/titles/admin/maniacs → ManiacAdmin. */
	.get(
		"/",
		describe({
			response: maniacAdminSchema,
			summary: "The Maniac title numbers and what they would give today",
			tags: TAGS,
		}),
		async (c) => c.json(await maniacAdminView())
	)
	/** PUT /api/titles/admin/maniacs { ...numbers, reason } → ManiacAdmin. */
	.put(
		"/",
		describe({
			response: maniacAdminSchema,
			summary: "Change the Maniac title numbers, or switch them on or off",
			tags: TAGS,
		}),
		idempotent(),
		validate("json", maniacSettingsInputSchema),
		async (c) => {
			await saveManiacSettings(staffActorOf(c), c.req.valid("json"));
			return c.json(await maniacAdminView());
		}
	);
