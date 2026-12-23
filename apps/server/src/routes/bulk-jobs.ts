// The player's own bulk jobs (#1721): what is running and the results they
// have not seen, on every page. Mounted at /api/bulk-jobs. The routes that
// start one belong to what it works on (./inventory/bulk.ts,
// ./progression/hub.ts); services/bulk-jobs does the work.
import { BULK_DROPS_PAGE } from "@hype/contracts/bulk-jobs";
import {
	bulkDropsPageSchema,
	bulkJobListSchema,
	bulkJobSchema,
	bulkJobViewSchema,
} from "@hype/contracts/bulk-jobs-schemas";
import { MAX_LIMIT, pageQuerySchema } from "@hype/db/lib/pagination";
import { Hono } from "hono";
import { z } from "zod";

import {
	type AppEnv,
	currentUser,
	objectId,
	rateLimit,
	requireUser,
	validate,
} from "../lib/http";
import { describe } from "../lib/route-meta";
import {
	getBulkJob,
	listBulkDrops,
	listBulkJobs,
	seeBulkJob,
	stopBulkJob,
} from "../services/bulk-jobs/views";

const TAGS = ["bulk-jobs"];
const NOT_FOUND = {
	code: "BULK_JOB_NOT_FOUND",
	description: "Not one of your bulk jobs, or removed 90 days after its end",
	status: 404,
};

const idParam = z.object({ id: objectId });
const dropsQuery = pageQuerySchema.extend({
	limit: z.coerce.number().int().min(1).max(MAX_LIMIT).default(BULK_DROPS_PAGE),
});

const changeLimit = rateLimit({
	key: "bulk-jobs.change",
	max: 60,
	windowMs: 60_000,
});

export const bulkJobRoutes = new Hono<AppEnv>()
	.get(
		"/",
		describe({
			description:
				"The signed-in player's running bulk jobs (chests, auto craft, contract claims) and the finished ones they have not looked at, newest first. Live topic `bulk-jobs`.",
			response: bulkJobListSchema,
			summary: "Your running and new bulk jobs",
			tags: TAGS,
		}),
		requireUser,
		async (c) => c.json(await listBulkJobs(currentUser(c).id))
	)
	.get(
		"/:id",
		describe({
			errors: [NOT_FOUND],
			response: bulkJobViewSchema,
			summary: "One of your bulk jobs with its details",
			tags: TAGS,
		}),
		requireUser,
		validate("param", idParam),
		async (c) =>
			c.json(await getBulkJob(currentUser(c).id, c.req.valid("param").id))
	)
	.get(
		"/:id/drops",
		describe({
			description:
				"What the job gave, best first (quality, then Unusual, then price). The same items are one row with a count.",
			errors: [NOT_FOUND],
			response: bulkDropsPageSchema,
			summary: "The items a bulk job gave",
			tags: TAGS,
		}),
		requireUser,
		validate("param", idParam),
		validate("query", dropsQuery),
		async (c) =>
			c.json(
				await listBulkDrops(
					currentUser(c).id,
					c.req.valid("param").id,
					c.req.valid("query")
				)
			)
	)
	.post(
		"/:id/stop",
		describe({
			description:
				"The job ends after the group it is on. What it did stays done. A finished job stays as it is.",
			errors: [NOT_FOUND],
			response: bulkJobSchema,
			summary: "Stop a running bulk job",
			tags: TAGS,
		}),
		requireUser,
		changeLimit,
		validate("param", idParam),
		async (c) =>
			c.json(await stopBulkJob(currentUser(c).id, c.req.valid("param").id))
	)
	.post(
		"/:id/seen",
		describe({
			description:
				"Takes a finished job off the list of new results. A running job stays on it.",
			errors: [NOT_FOUND],
			response: bulkJobSchema,
			summary: "Mark the result of a bulk job as seen",
			tags: TAGS,
		}),
		requireUser,
		changeLimit,
		validate("param", idParam),
		async (c) =>
			c.json(await seeBulkJob(currentUser(c).id, c.req.valid("param").id))
	);
