// The settings of the running and the next seasons (#534): the Seasons tab of
// /admin/progression on the website. Mounted under /admin/season-plans, behind
// the admin role of ./admin.
import {
	seasonPlanInputSchema,
	seasonPlansSchema,
} from "@hype/contracts/season-plans";
import { Hono } from "hono";
import { z } from "zod";

import { type AppEnv, validate } from "../../lib/http";
import { idempotent } from "../../lib/idempotency";
import { describe } from "../../lib/route-meta";
import { staffActorOf } from "../../lib/staff-audit";
import {
	saveSeasonPlan,
	seasonPlans,
} from "../../services/progression/seasons/plan-admin";

const numberParam = z.object({
	number: z.coerce.number().int().min(1).max(100_000),
});

export const seasonPlanAdminRoutes = new Hono<AppEnv>()
	.get(
		"/",
		describe({
			response: seasonPlansSchema,
			summary: "The name, boss and goal of the running and the next seasons",
		}),
		async (c) => c.json(await seasonPlans())
	)
	.put(
		"/:number",
		describe({
			response: seasonPlansSchema,
			summary: "Change the name, boss and goal of a season (audited)",
		}),
		idempotent(),
		validate("param", numberParam),
		validate("json", seasonPlanInputSchema),
		async (c) =>
			c.json(
				await saveSeasonPlan(
					c.req.valid("param").number,
					c.req.valid("json"),
					staffActorOf(c)
				)
			)
	);
