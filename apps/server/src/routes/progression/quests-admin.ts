// The editor of daily contracts (#1699): /admin/progression/daily-pool on the
// website. Mounted under /admin/quests, behind the admin role of ./admin.
import {
	dailyContractForEditSchema,
	dailyContractInputSchema,
	dailyContractPreviewSchema,
} from "@hype/contracts/daily-contracts";
import { Hono } from "hono";
import { z } from "zod";

import { type AppEnv, objectId, validate } from "../../lib/http";
import { idempotent } from "../../lib/idempotency";
import { describe } from "../../lib/route-meta";
import { staffActorOf } from "../../lib/staff-audit";
import {
	createDailyContract,
	dailyContractForEdit,
	previewDailyContract,
	removeDailyContract,
	setDailyContractEnabled,
	updateDailyContract,
} from "../../services/progression/quest-admin";

const idParam = z.object({ id: objectId });

/** `AdminQuestDto` (@hype/contracts/progression). */
const questSchema = z.object({
	_id: z.string(),
	description: z.string(),
	enabled: z.boolean(),
	id: z.string(),
	legacyId: z.union([z.number(), z.string()]).nullable(),
	points: z.number(),
	reward: z.number(),
});

export const questAdminRoutes = new Hono<AppEnv>()
	.post(
		"/",
		describe({
			response: questSchema,
			status: 201,
			summary: "Add a daily contract, or a copy of one (audited)",
		}),
		idempotent(),
		validate("json", dailyContractInputSchema),
		async (c) =>
			c.json(
				await createDailyContract(c.req.valid("json"), staffActorOf(c)),
				201
			)
	)
	/** Saves nothing: the same checks as a save, and the card players get. */
	.post(
		"/preview",
		describe({
			response: dailyContractPreviewSchema,
			summary: "The card of a daily contract before it is saved",
		}),
		idempotent(),
		validate("json", dailyContractInputSchema),
		async (c) => c.json(await previewDailyContract(c.req.valid("json")))
	)
	.get(
		"/:id",
		describe({
			response: dailyContractForEditSchema,
			summary: "A daily contract for the editor",
		}),
		validate("param", idParam),
		async (c) => c.json(await dailyContractForEdit(c.req.valid("param").id))
	)
	.put(
		"/:id",
		describe({
			response: questSchema,
			summary:
				"Change a daily contract; players who hold it keep it as it was (audited)",
		}),
		idempotent(),
		validate("param", idParam),
		validate("json", dailyContractInputSchema),
		async (c) =>
			c.json(
				await updateDailyContract(
					c.req.valid("param").id,
					c.req.valid("json"),
					staffActorOf(c)
				)
			)
	)
	.patch(
		"/:id",
		describe({
			response: questSchema,
			summary: "Turn a daily contract on or off (audited)",
		}),
		idempotent(),
		validate("param", idParam),
		validate("json", z.object({ enabled: z.boolean() })),
		async (c) =>
			c.json(
				await setDailyContractEnabled(
					c.req.valid("param").id,
					c.req.valid("json").enabled,
					staffActorOf(c)
				)
			)
	)
	.delete(
		"/:id",
		describe({
			response: z.object({ id: z.string() }),
			summary: "Remove a daily contract; progress and history stay (audited)",
		}),
		idempotent(),
		validate("param", idParam),
		async (c) =>
			c.json(
				await removeDailyContract(c.req.valid("param").id, staffActorOf(c))
			)
	);
