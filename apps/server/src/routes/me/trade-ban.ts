// /api/me/trade-ban: the signed-in player's trade ban in force and its appeal
// (#1695, services/admin/trade-bans.ts). No staff names.
//
//   GET  /         the ban, or null
//   POST /appeal   appeal it, once per ban
import { noQuerySchema } from "@hype/contracts/tf2-shared/query";
import {
	ownTradeBanResponse,
	tradeBanAppealSchema,
	tradeBanDoneResponse,
} from "@hype/contracts/trade-bans";
import { Hono } from "hono";

import {
	type AppEnv,
	currentUser,
	rateLimit,
	requireUser,
	validate,
} from "../../lib/http";
import { idempotent } from "../../lib/idempotency";
import { describe } from "../../lib/route-meta";
import { ownTradeBan } from "../../services/admin/trade-ban-views";
import { appealTradeBan } from "../../services/admin/trade-bans";

const readLimit = rateLimit({
	key: "me.trade-ban.read",
	max: 120,
	store: "memory",
	windowMs: 60_000,
});
const appealLimit = rateLimit({
	key: "me.trade-ban.appeal",
	max: 10,
	windowMs: 60_000,
});

export const ownTradeBanRoutes = new Hono<AppEnv>()
	.get(
		"/",
		describe({
			description:
				"The trade ban in force on the account with its reason, end date and appeal, or null.",
			errors: [{ code: "VALIDATION_ERROR", status: 400 }],
			response: ownTradeBanResponse,
			summary: "Your trade ban",
			tags: ["me"],
		}),
		requireUser,
		readLimit,
		validate("query", noQuerySchema),
		async (c) => c.json(await ownTradeBan(currentUser(c).id))
	)
	.post(
		"/appeal",
		describe({
			errors: [
				{ code: "NO_TRADE_BAN", status: 404 },
				{ code: "APPEAL_SENT", status: 409 },
			],
			response: tradeBanDoneResponse,
			summary: "Appeal your trade ban (once per ban)",
			tags: ["me"],
		}),
		requireUser,
		appealLimit,
		idempotent(),
		validate("json", tradeBanAppealSchema),
		async (c) => {
			await appealTradeBan(currentUser(c).id, c.req.valid("json").message);
			return c.json({ ok: true as const });
		}
	);
