// Bulk openings and auto crafts as a saved job (#1721), mounted at
// /api/inventory next to the single actions. The `key` in the body is made
// once per press and is unique per player, so these need no Idempotency-Key.
import { BULK_MAX } from "@hype/contracts/bulk-jobs";
import {
	bulkJobStartSchema,
	chestJobStartSchema,
} from "@hype/contracts/bulk-jobs-schemas";
import { AUTO_SLOT_MAX } from "@hype/contracts/collection-auto-slot";
import { autoSlotRulesSchema } from "@hype/contracts/collection-auto-slot-schemas";
import { Hono } from "hono";
import { z } from "zod";

import {
	type AppEnv,
	objectId,
	rateLimit,
	requireUser,
	validate,
} from "../../lib/http";
import { describe } from "../../lib/route-meta";
import {
	startCardsJob,
	startChestJob,
	startCollectionJob,
	startTakeOutJob,
} from "../../services/bulk-jobs/start";
import { me } from "./shared";

/** Hand-picked chests in one request; it has to fit the body limit. */
const CHOSEN_MAX = 5000;

const pressKey = z.string().trim().min(8).max(100);

export const inventoryBulkRoutes = new Hono<AppEnv>()
	.post(
		"/chests/jobs",
		describe({
			description:
				"One press is one job that the server carries out, whatever happens to the page. Up to 10 chests open right away and come back in `results`; more are opened in the background (`GET /api/bulk-jobs/:id`). The same `key` again, or a press while another chest job runs, answers that job with `started: false`.",
			errors: [
				{
					code: "NO_CHESTS",
					description: "No unopened chest of this kind",
					status: 400,
				},
			],
			response: chestJobStartSchema,
			summary: "Open chests as one saved job",
		}),
		requireUser,
		rateLimit({ key: "inventory.chests", max: 60, windowMs: 60_000 }),
		validate(
			"json",
			z.object({
				key: pressKey,
				pick: z.union([
					z.object({ ids: z.array(objectId).min(1).max(CHOSEN_MAX) }),
					z.object({
						count: z.number().int().min(1).max(BULK_MAX),
						// One kind only: "open N of this chest" (#1077).
						itemId: objectId.optional(),
					}),
				]),
			})
		),
		async (c) => c.json(await startChestJob(me(c), c.req.valid("json")))
	)
	.post(
		"/cards/jobs",
		describe({
			description:
				"Crafts sets of one series and opens their supply crates as one saved job; without `count` as many as the cards allow. The same `key` again, or a press while another auto craft runs, answers that job with `started: false`.",
			errors: [
				{
					code: "INCOMPLETE_SET",
					description: "The cards do not make one set",
					status: 400,
				},
				{
					code: "SERIES_NOT_FOUND",
					description: "No such card series",
					status: 404,
				},
			],
			response: bulkJobStartSchema,
			summary: "Craft card sets as one saved job",
		}),
		requireUser,
		rateLimit({ key: "inventory.craft", max: 20, windowMs: 60_000 }),
		validate(
			"json",
			z.object({
				count: z.number().int().min(1).max(BULK_MAX).optional(),
				key: pressKey,
				series: z.number().int().min(1),
			})
		),
		async (c) => c.json(await startCardsJob(me(c), c.req.valid("json")))
	)
	.post(
		"/collection/auto-slot/jobs",
		describe({
			description:
				"Slots the confirmed copies into the collection book, as one saved job. Every copy is checked again right before it is slotted: one that is gone, in a trade or against `rules` by then is skipped and named in the job's detail, never swapped for another. The same `key` again, or a press while another Auto slot runs, answers that job with `started: false`.",
			response: bulkJobStartSchema,
			summary: "Slot copies into the collection book as one saved job",
		}),
		requireUser,
		rateLimit({ key: "inventory.auto-slot-run", max: 20, windowMs: 60_000 }),
		validate(
			"json",
			z.object({
				copies: z
					.array(z.object({ id: objectId, itemId: objectId }))
					.min(1)
					.max(AUTO_SLOT_MAX),
				key: pressKey,
				rules: autoSlotRulesSchema,
			})
		),
		async (c) => c.json(await startCollectionJob(me(c), c.req.valid("json")))
	)
	.post(
		"/collection/take-out/jobs",
		describe({
			description:
				"Takes the copies of these entries (`slotId` of the player's own book) out of the collection book, as one saved job. Each copy goes back to the inventory as it was. An entry that is gone, or that has no copy, is skipped with the reason. The same `key` again, or a press while another such job runs, answers that job with `started: false`.",
			response: bulkJobStartSchema,
			summary: "Take items out of the collection book as one saved job",
		}),
		requireUser,
		rateLimit({ key: "inventory.take-out-run", max: 20, windowMs: 60_000 }),
		validate(
			"json",
			z.object({
				ids: z.array(objectId).min(1).max(AUTO_SLOT_MAX),
				key: pressKey,
			})
		),
		async (c) => c.json(await startTakeOutJob(me(c), c.req.valid("json")))
	);
