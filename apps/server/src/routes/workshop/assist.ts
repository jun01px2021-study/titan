// /api/workshop/designer/assist: "Write it for me" of the Item Designer (#1176).
//
//   GET    /assist    whether it is on (public)
//   POST   /assist    an idea and a kind in, the draft's fields out; signed in
//
// It is on only with WORKSHOP_ASSIST_API_KEY, _MODEL and _URL all set. Nothing
// is saved, so there is no `idempotent()`: a second try is a new answer. Banned
// players are stopped by lib/ban-gate.ts like on every other route.
import { ASSIST_PER_HOUR } from "@hype/contracts/workshop-assist";
import {
	assistFill,
	assistRequest,
	assistStatus,
} from "@hype/contracts/workshop-assist-schemas";
import { Hono } from "hono";
import { createMiddleware } from "hono/factory";

import { type AppEnv, rateLimit, requireUser, validate } from "../../lib/http";
import { describe } from "../../lib/route-meta";
import {
	assistEnabled,
	requireAssist,
	writeForMe,
} from "../../services/workshop/assist";
import { ASSIST_ERRORS } from "../../services/workshop/assist-errors";

/** Off is said before a try is counted. */
const mustBeOn = createMiddleware<AppEnv>(async (_, next) => {
	requireAssist();
	await next();
});

export const assistRoutes = new Hono<AppEnv>()
	.get(
		"/assist",
		describe({
			response: assistStatus,
			summary: 'Whether the Item Designer\'s "Write it for me" is on',
		}),
		(c) => c.json({ enabled: assistEnabled() })
	)
	.post(
		"/assist",
		describe({
			errors: ASSIST_ERRORS,
			response: assistFill,
			summary:
				"Fill an Item Designer draft from a short idea (nothing is saved)",
		}),
		requireUser,
		mustBeOn,
		rateLimit({
			key: "workshop.assist",
			max: ASSIST_PER_HOUR,
			windowMs: 3_600_000,
		}),
		validate("json", assistRequest),
		async (c) => c.json(await writeForMe(c.req.valid("json")))
	);
