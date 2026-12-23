// Ban appeals in the staff console (/admin/ban-appeals, #1629): their own
// records, out of the Support tickets list. Mounted at /api/admin by
// ../admin.ts. The player's side is ../core/ban-appeal.ts.
//
//   GET    /ban-appeals?q&status&date&cursor  mod    newest first
//   POST   /ban-appeals                       mod    add one on a player's behalf (staff log)
//   GET    /ban-appeals/:number               mod    one, with the ban, vote, notes and messages
//   PATCH  /ban-appeals/:number               mod    edit or reopen (staff log)
//   POST   /ban-appeals/:number/replies       mod    answer the player
//   POST   /ban-appeals/:number/notes         mod    a note only staff see
//   POST   /ban-appeals/:number/decide        mod    accept, shorten or deny (staff log)
//   DELETE /ban-appeals/:number               admin  delete, with a reason (staff log)
import { staffReasonSchema } from "@hype/contracts/admin";
import {
	adminBanAppealDetailSchema,
	adminBanAppealListResponse,
	BAN_APPEAL_DATE_FILTERS,
	BAN_APPEAL_STATUS_FILTERS,
	banAppealCreateSchema,
	banAppealDecideResponse,
	banAppealDecideSchema,
	banAppealNoteCreateSchema,
	banAppealStaffReplySchema,
	banAppealUpdateSchema,
} from "@hype/contracts/admin-ban-appeals";
import { Hono } from "hono";
import { z } from "zod";

import {
	type AppContext,
	type AppEnv,
	requireRole,
	validate,
} from "../../lib/http";
import { idempotent } from "../../lib/idempotency";
import { describe } from "../../lib/route-meta";
import {
	addAppealNote,
	addBanAppeal,
	deleteBanAppeal,
	replyAsStaff,
	updateBanAppeal,
} from "../../services/admin/ban-appeal-admin";
import { decideBanAppeal } from "../../services/admin/ban-appeal-decide";
import type { AppealStaff } from "../../services/admin/ban-appeal-powers";
import { getBanAppeal, listBanAppeals } from "../../services/admin/ban-appeals";
import { actorOf, isRoot } from "./shared";

const listQuery = z.object({
	cursor: z.string().max(512).optional(),
	date: z.enum(BAN_APPEAL_DATE_FILTERS).default("all"),
	limit: z.coerce.number().int().min(1).max(100).default(30),
	/** Name, SteamID or number. */
	q: z.string().trim().max(64).optional(),
	status: z.enum(BAN_APPEAL_STATUS_FILTERS).default("all"),
});

const numberParam = z.object({
	number: z.coerce.number().int().positive().max(2_147_483_647),
});

const NOT_FOUND = { code: "APPEAL_NOT_FOUND", status: 404 } as const;
const OWN = { code: "OWN_APPEAL", status: 403 } as const;

const staffOf = (c: AppContext): AppealStaff => ({
	...actorOf(c),
	root: isRoot(c),
});

export const banAppealAdminRoutes = new Hono<AppEnv>()
	.get(
		"/ban-appeals",
		describe({
			errors: [{ code: "INVALID_CURSOR", status: 400 }],
			response: adminBanAppealListResponse,
			summary: "Ban appeals, newest first, by the list's filters",
		}),
		requireRole("mod"),
		validate("query", listQuery),
		async (c) => c.json(await listBanAppeals(c.req.valid("query")))
	)
	.post(
		"/ban-appeals",
		describe({
			errors: [
				{ code: "PLAYER_NOT_FOUND", status: 404 },
				{ code: "NOT_BANNED", status: 409 },
				{ code: "APPEAL_OPEN", status: 409 },
				OWN,
			],
			response: adminBanAppealDetailSchema,
			status: 201,
			summary:
				"Add a ban appeal on a banned player's behalf; opens the staff vote (logged)",
		}),
		requireRole("mod"),
		idempotent(),
		validate("json", banAppealCreateSchema),
		async (c) =>
			c.json(await addBanAppeal(staffOf(c), c.req.valid("json")), 201)
	)
	.get(
		"/ban-appeals/:number",
		describe({
			errors: [NOT_FOUND],
			response: adminBanAppealDetailSchema,
			summary:
				"One ban appeal with the ban, earlier bans and appeals, the vote, notes and messages",
		}),
		requireRole("mod"),
		validate("param", numberParam),
		async (c) =>
			c.json(await getBanAppeal(c.req.valid("param").number, staffOf(c)))
	)
	.patch(
		"/ban-appeals/:number",
		describe({
			errors: [
				NOT_FOUND,
				OWN,
				{ code: "NOT_EDITABLE", status: 409 },
				{ code: "APPEAL_OPEN", status: 409 },
			],
			response: adminBanAppealDetailSchema,
			summary: "Edit a ban appeal, or open a decided one again (logged)",
		}),
		requireRole("mod"),
		idempotent(),
		validate("param", numberParam),
		validate("json", banAppealUpdateSchema),
		async (c) =>
			c.json(
				await updateBanAppeal(
					staffOf(c),
					c.req.valid("param").number,
					c.req.valid("json")
				)
			)
	)
	.post(
		"/ban-appeals/:number/replies",
		describe({
			errors: [NOT_FOUND, OWN, { code: "APPEAL_CLOSED", status: 409 }],
			response: adminBanAppealDetailSchema,
			status: 201,
			summary: "Answer the player on their open ban appeal",
		}),
		requireRole("mod"),
		idempotent(),
		validate("param", numberParam),
		validate("json", banAppealStaffReplySchema),
		async (c) =>
			c.json(
				await replyAsStaff(
					staffOf(c),
					c.req.valid("param").number,
					c.req.valid("json").message
				),
				201
			)
	)
	.post(
		"/ban-appeals/:number/notes",
		describe({
			errors: [NOT_FOUND, OWN],
			response: adminBanAppealDetailSchema,
			status: 201,
			summary: "Add a note only staff see to a ban appeal",
		}),
		requireRole("mod"),
		idempotent(),
		validate("param", numberParam),
		validate("json", banAppealNoteCreateSchema),
		async (c) =>
			c.json(
				await addAppealNote(
					staffOf(c),
					c.req.valid("param").number,
					c.req.valid("json").text
				),
				201
			)
	)
	.post(
		"/ban-appeals/:number/decide",
		describe({
			errors: [
				NOT_FOUND,
				{ code: "DECISION_NOT_ALLOWED", status: 409 },
				{ code: "NOT_SHORTER", status: 409 },
			],
			response: banAppealDecideResponse,
			summary:
				"Accept (lifts the ban), shorten or deny a ban appeal; opens a staff vote when someone else gave the ban (logged)",
		}),
		requireRole("mod"),
		idempotent(),
		validate("param", numberParam),
		validate("json", banAppealDecideSchema),
		async (c) =>
			c.json(
				await decideBanAppeal(
					staffOf(c),
					c.req.valid("param").number,
					c.req.valid("json")
				)
			)
	)
	.delete(
		"/ban-appeals/:number",
		describe({
			errors: [NOT_FOUND, { code: "BAN_REVIEW_OPEN", status: 409 }],
			response: z.object({ ok: z.literal(true) }),
			summary: "Delete a ban appeal and its messages (logged)",
		}),
		requireRole("admin"),
		idempotent(),
		validate("param", numberParam),
		validate("json", staffReasonSchema),
		async (c) =>
			c.json(
				await deleteBanAppeal(
					staffOf(c),
					c.req.valid("param").number,
					c.req.valid("json").reason
				)
			)
	);
