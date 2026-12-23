// Staff side of player hire, mounted at /api/hire/admin. Moderators and above;
// every action goes through logStaffAction.
//
//   GET  /jobs?tab=open|ended   every job
//   POST /jobs/:id/end          { reason }              the fair split, now
//   GET  /settings              the fee
//   PUT  /settings              { feePercent, reason }  root only
import { staffReasonSchema } from "@hype/contracts/admin";
import {
	hireAdminJobsSchema,
	hireAdminQuerySchema,
	hireJobIdParamSchema,
	hireJobResultSchema,
	hireSettingsInputSchema,
	hireSettingsResponseSchema,
} from "@hype/contracts/hire";
import { Hono } from "hono";

import { type AppEnv, rateLimit, requireRole, validate } from "../../lib/http";
import { idempotent } from "../../lib/idempotency";
import { describe } from "../../lib/route-meta";
import { staffActorOf } from "../../lib/staff-audit";
import { HIRE_ERRORS as E } from "../../services/hire/errors";
import { hireAdminJobs } from "../../services/hire/read";
import {
	hireSettingsView,
	saveHireSettings,
} from "../../services/hire/settings";
import { oneJobView } from "../../services/hire/view";
import { staffEndJob } from "../../services/hire/work";

const TAGS = ["hire"];

const actionLimit = rateLimit({
	key: "hire.staff",
	max: 60,
	windowMs: 60 * 1000,
});

export const hireAdminRoutes = new Hono<AppEnv>()
	.use(requireRole("mod"))
	.get(
		"/jobs",
		describe({
			response: hireAdminJobsSchema,
			summary: "Every hire job, open or ended",
			tags: TAGS,
		}),
		validate("query", hireAdminQuerySchema),
		async (c) => c.json(await hireAdminJobs(c.req.valid("query")))
	)
	.post(
		"/jobs/:id/end",
		describe({
			errors: [E.notFound, E.wrongState],
			response: hireJobResultSchema,
			summary: "End a hire job: worked minutes are paid, the rest is refunded",
			tags: TAGS,
		}),
		actionLimit,
		idempotent(),
		validate("param", hireJobIdParamSchema),
		validate("json", staffReasonSchema),
		async (c) => {
			const job = await staffEndJob(
				staffActorOf(c),
				c.req.valid("param").id,
				c.req.valid("json").reason
			);
			return c.json({ job: await oneJobView(job) });
		}
	)
	.get(
		"/settings",
		describe({
			response: hireSettingsResponseSchema,
			summary: "The hire fee",
			tags: TAGS,
		}),
		async (c) => c.json(await hireSettingsView())
	)
	.put(
		"/settings",
		describe({
			response: hireSettingsResponseSchema,
			summary: "Change the hire fee (root)",
			tags: TAGS,
		}),
		requireRole("root"),
		actionLimit,
		idempotent(),
		validate("json", hireSettingsInputSchema),
		async (c) =>
			c.json(await saveHireSettings(staffActorOf(c), c.req.valid("json")))
	);
