// The weapon lists of the game servers (titantf/titan#1706): mods look, admins
// change weapons and go back to an older version. Each save is a version the
// servers load at their next map change, with a news entry in game and a row
// in the staff log.
import {
	BALANCE_ATTRIBUTES_MAX,
	BALANCE_LIST_IDS,
	BALANCE_NOTE_MAX,
	BALANCE_VALUE_MAX,
} from "@hype/contracts/balance/lists";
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
import {
	BALANCE_CHANGED,
	BALANCE_SAME,
	balanceList,
	balanceVersions,
	type LogBalance,
	rollBackBalance,
	saveBalance,
} from "../../../services/balance/versions";
import { text } from "./shared";

/** Weapons one save may change. */
const EDITS_MAX = 100;

const attribute = z.object({ name: z.string(), value: z.string() });
const change = z.object({ attributes: z.array(attribute), id: z.string() });
const versionNumber = z.number().int().min(0);

const listResponse = z.object({
	changes: z.array(change),
	servers: z.array(
		z.object({
			hostname: z.string(),
			id: z.string(),
			loadedAt: z.string(),
			version: versionNumber,
		})
	),
	version: versionNumber,
});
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

const listParam = z.object({ list: z.enum(BALANCE_LIST_IDS) });
const saveBody = z.object({
	base: versionNumber,
	changes: z
		.array(
			z.object({
				attributes: z
					.array(
						z.object({
							name: z.string().trim().min(1).max(63),
							value: z.string().trim().min(1).max(BALANCE_VALUE_MAX),
						})
					)
					.max(BALANCE_ATTRIBUTES_MAX),
				id: z.string().min(1).max(63),
			})
		)
		.min(1)
		.max(EDITS_MAX),
	note: text(BALANCE_NOTE_MAX).default(""),
});

/** The staff log row of a save, written in its transaction. */
const logAs =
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
	.post(
		"/balance/:list",
		describe({
			errors: [BALANCE_CHANGED, BALANCE_SAME],
			response: listResponse,
			summary: "Change weapons of a list (loads at the next map change)",
		}),
		requireRole("admin"),
		idempotent(),
		validate("param", listParam),
		validate("json", saveBody),
		async (c) => {
			const { base, changes, note } = c.req.valid("json");
			return c.json(
				await saveBalance({
					base,
					edits: changes,
					list: c.req.valid("param").list,
					log: logAs(c),
					note,
					userId: currentUser(c).id,
				})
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
					log: logAs(c),
					to,
					userId: currentUser(c).id,
				})
			);
		}
	);
