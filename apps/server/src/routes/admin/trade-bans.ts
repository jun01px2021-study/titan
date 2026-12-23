// Trade bans (#1695, services/admin/trade-bans.ts). Mounted at /api/admin by
// ../admin.ts. Every change is in the staff log.
//
//   GET  /users/:id/trade-bans    mod   a player's trade bans
//   POST /users/:id/trade-bans    mod   give one (only below your own role)
//   GET  /trade-bans              mod   appeals to answer, bans in force, ended ones
//   POST /trade-bans/:id/lift     mod   lift one: whoever gave it, or admin and up
//   POST /trade-bans/:id/appeal   mod   answer its appeal: the same people
import { staffReasonSchema } from "@hype/contracts/admin";
import {
	TRADE_BAN_LISTS,
	tradeBanAnswerSchema,
	tradeBanDoneResponse,
	tradeBanGivenResponse,
	tradeBanInputSchema,
	tradeBanListResponse,
	tradeBansResponse,
} from "@hype/contracts/trade-bans";
import { Hono } from "hono";
import { z } from "zod";

import {
	type AppEnv,
	HttpError,
	rateLimit,
	requireRole,
	validate,
} from "../../lib/http";
import { idempotent } from "../../lib/idempotency";
import { describe } from "../../lib/route-meta";
import {
	listPlayerTradeBans,
	listTradeBans,
} from "../../services/admin/trade-ban-views";
import {
	answerTradeBanAppeal,
	giveTradeBan,
	liftTradeBan,
} from "../../services/admin/trade-bans";
import { actorOf, assertCanModerate, idParam, loadTarget } from "./shared";

const giveLimit = rateLimit({
	key: "admin.trade-ban.give",
	max: 30,
	windowMs: 60_000,
});
const decideLimit = rateLimit({
	key: "admin.trade-ban.decide",
	max: 30,
	windowMs: 60_000,
});

const listQuery = z.object({
	cursor: z.string().max(512).optional(),
	list: z.enum(TRADE_BAN_LISTS).default("appeals"),
});

const decideErrors = [
	{ code: "FORBIDDEN", status: 403 },
	{ code: "TRADE_BAN_NOT_FOUND", status: 404 },
	{ code: "TRADE_BAN_CHANGED", status: 409 },
	{ code: "TRADE_BAN_ENDED", status: 409 },
] as const;

export const tradeBanRoutes = new Hono<AppEnv>()
	.get(
		"/users/:id/trade-bans",
		describe({
			response: tradeBansResponse,
			summary: "A player's trade bans, newest first",
		}),
		requireRole("mod"),
		validate("param", idParam),
		async (c) => {
			const target = await loadTarget(c.req.valid("param").id);
			return c.json(await listPlayerTradeBans(actorOf(c), target));
		}
	)
	.post(
		"/users/:id/trade-bans",
		describe({
			errors: [
				{ code: "CANNOT_MODIFY_SELF", status: 400 },
				{ code: "NO_STEAM_ID", status: 400 },
				{ code: "FORBIDDEN", status: 403 },
				{ code: "ALREADY_TRADE_BANNED", status: 409 },
			],
			response: tradeBanGivenResponse,
			summary: "Give a player a trade ban (they can still play)",
		}),
		requireRole("mod"),
		giveLimit,
		idempotent(),
		validate("param", idParam),
		validate("json", tradeBanInputSchema),
		async (c) => {
			const { id } = c.req.valid("param");
			const target = await loadTarget(id);
			assertCanModerate(c, target);
			const { name, steamId } = target;
			if (!steamId) {
				throw new HttpError(400, "NO_STEAM_ID", "This user has no SteamID");
			}
			const ban = await giveTradeBan(
				actorOf(c),
				{ id, name, steamId },
				c.req.valid("json")
			);
			return c.json({ id: ban.id, ok: true as const });
		}
	)
	.get(
		"/trade-bans",
		describe({
			response: tradeBanListResponse,
			summary: "Trade bans: appeals to answer, in force or ended, newest first",
		}),
		requireRole("mod"),
		validate("query", listQuery),
		async (c) => c.json(await listTradeBans(actorOf(c), c.req.valid("query")))
	)
	.post(
		"/trade-bans/:id/lift",
		describe({
			errors: [...decideErrors],
			response: tradeBanDoneResponse,
			summary: "Lift a trade ban (an open appeal counts as accepted)",
		}),
		requireRole("mod"),
		decideLimit,
		idempotent(),
		validate("param", idParam),
		validate("json", staffReasonSchema),
		async (c) => {
			await liftTradeBan(
				actorOf(c),
				c.req.valid("param").id,
				c.req.valid("json").reason
			);
			return c.json({ ok: true as const });
		}
	)
	.post(
		"/trade-bans/:id/appeal",
		describe({
			errors: [...decideErrors, { code: "NO_OPEN_APPEAL", status: 409 }],
			response: tradeBanDoneResponse,
			summary: "Answer a trade ban appeal (accepting it lifts the ban)",
		}),
		requireRole("mod"),
		decideLimit,
		idempotent(),
		validate("param", idParam),
		validate("json", tradeBanAnswerSchema),
		async (c) => {
			await answerTradeBanAppeal(
				actorOf(c),
				c.req.valid("param").id,
				c.req.valid("json")
			);
			return c.json({ ok: true as const });
		}
	);
