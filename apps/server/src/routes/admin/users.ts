// Users: search (list_users.php), detail, bans / sessions (manage.php) and
// balance adjustments (edit.php).
import {
	balanceInputSchema,
	banInputSchema,
	STAFF_ROLE_VALUES,
	seasonExcludedInputSchema,
	staffReasonSchema,
} from "@hype/contracts/admin";
import { IDEMPOTENCY_HEADER } from "@hype/contracts/idempotency";
import { ADMIN_USER_SORTS } from "@hype/contracts/staff-people";
import { pageQuerySchema, pageResult } from "@hype/db/lib/pagination";
import { Hono } from "hono";
import { z } from "zod";

import {
	type AppEnv,
	currentUser,
	notFound,
	rateLimit,
	requireRole,
	validate,
} from "../../lib/http";
import { idempotent } from "../../lib/idempotency";
import { describe } from "../../lib/route-meta";
import { auth } from "../../services";
import { adjustBalance } from "../../services/admin/balance";
import { assertReportExists } from "../../services/admin/ban-report";
import { requestUnban } from "../../services/admin/ban-unban";
import { banFromWebsite } from "../../services/admin/bans";
import { AdminError } from "../../services/admin/errors";
import { logStaffAction } from "../../services/admin/logs";
import { userCounts } from "../../services/admin/user-filters";
import { pickerUsers } from "../../services/admin/user-picker";
import {
	getUserDetail,
	searchUsers,
	USER_SEARCH_LIMIT,
} from "../../services/admin/users";
import { setSeasonExcluded } from "../../services/progression/seasons/excluded";
import { adminUserPageSchema } from "./people-schemas";
import {
	actorOf,
	assertCanModerate,
	idParam,
	isRoot,
	loadTarget,
	targetLabel,
} from "./shared";

const flag = z.enum(["0", "1"]).optional();

const userSearchQuery = pageQuerySchema.extend({
	banned: flag,
	/** `1`: also return the totals for the filter chips. */
	counts: flag,
	limit: z.coerce.number().int().min(1).max(USER_SEARCH_LIMIT).default(25),
	/**
	 * `1`: the player picker (#1056): ranked for the staff member (recent
	 * contacts and online players first, each with `online` and `reason`);
	 * with no `q`, those suggestions alone. Other filters are ignored.
	 */
	near: flag,
	/** `1`: Titan Plus runs now (staff who only have the staff perk left out). */
	plus: flag,
	q: z.string().trim().max(64).optional(),
	role: z.enum(["user", ...STAFF_ROLE_VALUES]).optional(),
	sort: z.enum(ADMIN_USER_SORTS).default("seen"),
	/** `1`: any staff role. */
	staff: flag,
});

const ok = { ok: true } as const;

export const usersRoutes = new Hono<AppEnv>()
	/**
	 * GET /api/admin/users?q&role&staff&banned&plus&sort&counts&page&limit
	 * (mod and up). `sort`: seen (default), joined, oldest, name. `role` with
	 * `staff=1` narrows the staff to one role.
	 */
	.get(
		"/users",
		describe({
			response: adminUserPageSchema,
			summary: "Search players (staff console)",
			tags: ["admin"],
		}),
		requireRole("mod"),
		validate("query", userSearchQuery),
		async (c) => {
			const query = c.req.valid("query");
			const { limit, page } = query;
			// The staff player pickers (#1056): ranked for the staff member, with
			// their recent contacts and online players when nothing is typed.
			if (query.near === "1") {
				const items = await pickerUsers(
					currentUser(c).id,
					query.q ?? "",
					limit
				);
				return c.json(pageResult(items, items.length, { limit, page: 1 }));
			}
			const [{ items, total }, counts] = await Promise.all([
				searchUsers({
					banned: query.banned === undefined ? undefined : query.banned === "1",
					limit,
					page,
					plus: query.plus === "1",
					q: query.q || undefined,
					role: query.role,
					sort: query.sort,
					staff: query.staff === "1",
				}),
				query.counts === "1" ? userCounts() : undefined,
			]);
			return c.json({
				...pageResult(items, total, { limit, page }),
				...(counts ? { counts } : {}),
			});
		}
	)
	/**
	 * GET /api/admin/users/:id — mod+. Session IPs / user agents only for
	 * admin+ viewing a lower role (see canSeeSessionDetails).
	 */
	.get(
		"/users/:id",
		describe({ summary: "User detail (sessions redacted per viewer)" }),
		requireRole("mod"),
		validate("param", idParam),
		async (c) => {
			const me = currentUser(c);
			const detail = await getUserDetail(c.req.valid("param").id, {
				id: me.id,
				role: me.role,
			});
			if (!detail) {
				throw notFound("User not found");
			}
			return c.json(detail);
		}
	)
	/**
	 * POST /api/admin/users/:id/ban { reason, expiresInDays?, expiresInMinutes?, servers?, reportNumber? }
	 * — mod+. Every server (default) also locks the website; a ban limited to
	 * some servers is game-only. Online servers it covers recheck their players.
	 * `reportNumber`: the report it is given from, which then shows the ban.
	 */
	.post(
		"/users/:id/ban",
		requireRole("mod"),
		rateLimit({ key: "admin.ban", max: 30, windowMs: 60_000 }),
		idempotent(),
		validate("param", idParam),
		validate("json", banInputSchema),
		async (c) => {
			const { id } = c.req.valid("param");
			const { reason, expiresInDays, expiresInMinutes, reportNumber, servers } =
				c.req.valid("json");
			const target = await loadTarget(id);
			assertCanModerate(c, target);
			if (reportNumber) {
				await assertReportExists(reportNumber);
			}
			// Ban row (history) + User mirror, one transaction;
			// a long ban also opens a staff vote (services/admin/ban-reviews.ts).
			const { banId, refreshed, reviewId } = await banFromWebsite(actorOf(c), {
				expiresInDays: expiresInDays || undefined,
				expiresInMinutes: expiresInMinutes || undefined,
				reason,
				reportNumber,
				servers,
				target: {
					id,
					label: targetLabel(target, id),
					steamId: target.steamId ?? null,
				},
			});
			return c.json({ ...ok, banId, refreshed, reviewId });
		}
	)
	/**
	 * POST /api/admin/users/:id/unban { reason } — mod+. The issuer of every
	 * active ban, or root, lifts them now (website and in-game) and game
	 * servers re-read the player's `bans` section: `{ pending: false, revoked }`.
	 * Anyone else opens a staff vote instead: `{ pending: true, reviewId }`
	 * (services/admin/ban-unban.ts).
	 */
	.post(
		"/users/:id/unban",
		requireRole("mod"),
		idempotent(),
		validate("param", idParam),
		validate("json", staffReasonSchema),
		async (c) => {
			const { id } = c.req.valid("param");
			const target = await loadTarget(id);
			assertCanModerate(c, target);
			const result = await requestUnban(actorOf(c), {
				reason: c.req.valid("json").reason,
				target: {
					id,
					label: targetLabel(target, id),
					steamId: target.steamId ?? null,
				},
			});
			return c.json({ ...ok, ...result });
		}
	)
	/** POST /api/admin/users/:id/revoke-sessions { reason } — admin+. */
	.post(
		"/users/:id/revoke-sessions",
		requireRole("admin"),
		idempotent(),
		validate("param", idParam),
		validate("json", staffReasonSchema),
		async (c) => {
			const { id } = c.req.valid("param");
			const { reason } = c.req.valid("json");
			const target = await loadTarget(id);
			assertCanModerate(c, target);
			await auth.api.revokeUserSessions({
				body: { userId: id },
				headers: c.req.raw.headers,
			});
			await logStaffAction(
				actorOf(c),
				`signed ${targetLabel(target, id)} out of all sessions (${reason})`
			);
			return c.json(ok);
		}
	)
	/**
	 * POST /api/admin/users/:id/season-excluded { excluded, reason } — admin+
	 * (#753). Leaves the account out of the season standings, rank badges and
	 * top 100 payout, or puts it back; it keeps its season XP and level. For
	 * staff automation accounts, so it works on staff and on yourself too.
	 * Written to the staff log with the reason.
	 */
	.post(
		"/users/:id/season-excluded",
		describe({
			response: z.object({ ok: z.literal(true), seasonExcluded: z.boolean() }),
			summary: "Leave a user out of season standings and rewards (admin)",
		}),
		requireRole("admin"),
		idempotent(),
		validate("param", idParam),
		validate("json", seasonExcludedInputSchema),
		async (c) => {
			const { id } = c.req.valid("param");
			const { excluded, reason } = c.req.valid("json");
			const target = await loadTarget(id);
			await setSeasonExcluded(
				actorOf(c),
				{ id, label: targetLabel(target, id) },
				{ excluded, reason }
			);
			return c.json({ ...ok, seasonExcluded: excluded });
		}
	)
	/**
	 * POST /api/admin/users/:id/balance { currency, amount, note? } — root
	 * (legacy master-only edit.php), admin for reward tickets. The
	 * `Idempotency-Key` header is also the ledger reference, so a replay never
	 * applies twice.
	 */
	.post(
		"/users/:id/balance",
		describe({
			summary: "Adjust a user's balance (root; reward tickets: admin)",
		}),
		requireRole("admin"),
		rateLimit({ key: "admin.balance", max: 30, windowMs: 60_000 }),
		idempotent(),
		validate("param", idParam),
		validate("json", balanceInputSchema),
		async (c) => {
			const { id } = c.req.valid("param");
			const body = c.req.valid("json");
			if (body.currency !== "tickets" && !isRoot(c)) {
				throw new AdminError(
					403,
					"FORBIDDEN",
					"Only a root admin can change this balance"
				);
			}
			// Their own balance too: another admin has to do it (#2184).
			if (id === currentUser(c).id && !isRoot(c)) {
				throw new AdminError(
					403,
					"SELF_GRANT_FORBIDDEN",
					"You cannot change your own balance. Another admin has to do it."
				);
			}
			const balances = await adjustBalance(actorOf(c), {
				...body,
				// idempotent() rejects requests without a valid key.
				idempotencyKey: c.req.header(IDEMPOTENCY_HEADER) ?? "",
				targetUserId: id,
			});
			return c.json({ balances });
		}
	);
