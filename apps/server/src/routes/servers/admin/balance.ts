// The weapon lists of the game servers (titantf/titan#1706): mods look, admins
// put changes to the staff vote (/api/admin/workshop-reviews) and go back to an
// older version. What the vote accepts, and each roll back, is a version the
// servers load at their next map change, with a news entry in game and a row in
// the staff log.
import { BALANCE_NOTE_MAX } from "@hype/contracts/balance/lists";
import { type Context, Hono } from "hono";
import { z } from "zod";

import {
	type AppEnv,
	currentUser,
	requireRole,
	validate,
} from "../../../lib/http";
import { idempotent } from "../../../lib/idempotency";
import { describe } from "../../../lib/route-meta";
import { staffActorOf } from "../../../lib/staff-audit";
import { logStaffAction } from "../../../services/admin/logs";
import { balanceResults } from "../../../services/balance/results";
import { proposeBalance } from "../../../services/balance/staff-changes";
import {
	BALANCE_CHANGED,
	BALANCE_SAME,
	balanceList,
	balanceVersions,
	type LogBalance,
	rollBackBalance,
} from "../../../services/balance/versions";
import {
	attribute,
	attributesBody,
	listParam,
	listResponse,
	versionNumber,
	weaponId,
} from "../../balance-schemas";
import { text } from "./shared";

/** Weapons one change may hold. */
const EDITS_MAX = 100;

const versionsResponse = z.object({
	items: z.array(
		z.object({
			by: z.object({ id: z.string(), name: z.string() }).nullable(),
			createdAt: z.string(),
			diffs: z.array(
				z.object({
					after: z.array(attribute),
					before: z.array(attribute),
					id: z.string(),
					name: z.string(),
				})
			),
			live: z.boolean(),
			note: z.string(),
			number: versionNumber,
			restored: versionNumber.nullable(),
			source: z.enum(["edit", "rollback", "vote"]),
		})
	),
	next: versionNumber.nullable(),
});

const resultsResponse = z.object({
	items: z.array(
		z.object({
			extended: z.boolean(),
			id: z.string(),
			map: z.string(),
			name: z.string(),
			versions: z.array(
				z.object({
					lostTries: z.number().int(),
					runs: z.number().int(),
					seconds: z.number().nullable(),
					tries: z.number().int(),
					version: versionNumber,
				})
			),
		})
	),
});

const saveBody = z.object({
	base: versionNumber,
	changes: z
		.array(z.object({ attributes: attributesBody, id: weaponId }))
		.min(1)
		.max(EDITS_MAX),
	note: text(BALANCE_NOTE_MAX).default(""),
});

/** The staff log row of a roll back, written in its transaction. */
export const logBalanceAs =
	(c: Context<AppEnv>): LogBalance =>
	(action, session) =>
		logStaffAction(staffActorOf(c), action, { session });

export const balanceRoutes = new Hono<AppEnv>()
	.get(
		"/balance/:list",
		describe({
			response: listResponse,
			summary: "A weapon list: its live version and what each server runs",
		}),
		requireRole("mod"),
		validate("param", listParam),
		async (c) => c.json(await balanceList(c.req.valid("param").list))
	)
	.get(
		"/balance/:list/versions",
		describe({
			response: versionsResponse,
			summary: "Every version of a weapon list, newest first",
		}),
		requireRole("mod"),
		validate("param", listParam),
		validate(
			"query",
			z.object({ before: z.coerce.number().int().min(1).optional() })
		),
		async (c) =>
			c.json(
				await balanceVersions(
					c.req.valid("param").list,
					c.req.valid("query").before
				)
			)
	)
	.get(
		"/balance/:list/results",
		describe({
			response: resultsResponse,
			summary: "MvM runs, middle time and lost tries on each version of a list",
		}),
		requireRole("mod"),
		validate("param", listParam),
		async (c) => c.json(await balanceResults(c.req.valid("param").list))
	)
	.post(
		"/balance/:list",
		describe({
			errors: [BALANCE_CHANGED, BALANCE_SAME],
			response: z.object({ reviewId: z.string() }),
			status: 201,
			summary: "Put a change to weapons of a list to the staff vote",
		}),
		requireRole("admin"),
		idempotent(),
		validate("param", listParam),
		validate("json", saveBody),
		async (c) => {
			const { base, changes, note } = c.req.valid("json");
			return c.json(
				await proposeBalance(currentUser(c).id, {
					base,
					edits: changes,
					list: c.req.valid("param").list,
					note,
				}),
				201
			);
		}
	)
	.post(
		"/balance/:list/rollback",
		describe({
			errors: [BALANCE_CHANGED, BALANCE_SAME],
			response: listResponse,
			summary: "Go back to an older version of a list (0: the config file)",
		}),
		requireRole("admin"),
		idempotent(),
		validate("param", listParam),
		validate("json", z.object({ base: versionNumber, to: versionNumber })),
		async (c) => {
			const { base, to } = c.req.valid("json");
			return c.json(
				await rollBackBalance({
					base,
					list: c.req.valid("param").list,
					log: logBalanceAs(c),
					to,
					userId: currentUser(c).id,
				})
			);
		}
	);
