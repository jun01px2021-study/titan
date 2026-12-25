// Shadow bans (#261, services/admin/shadow-bans.ts). Mounted at /api/admin by
// ../admin.ts. Every change is in the staff log. Staff only: the player has no
// route that tells them.
//
//   GET  /users/:id/shadow-bans   mod   a player's shadow bans
//   POST /users/:id/shadow-bans   mod   give one (only below your own role, never to staff)
//   POST /shadow-bans/:id/lift    mod   lift one: whoever gave it, or admin and up
import { staffReasonSchema } from "@hype/contracts/admin";
import {
	shadowBanDoneResponse,
	shadowBanGivenResponse,
	shadowBanInputSchema,
	shadowBansResponse,
} from "@hype/contracts/shadow-bans";
import { Hono } from "hono";

import {
	type AppEnv,
	HttpError,
	rateLimit,
	requireRole,
	validate,
} from "../../lib/http";
import { idempotent } from "../../lib/idempotency";
import { describe } from "../../lib/route-meta";
import { listPlayerShadowBans } from "../../services/admin/shadow-ban-views";
import { giveShadowBan, liftShadowBan } from "../../services/admin/shadow-bans";
import { actorOf, assertCanModerate, idParam, loadTarget } from "./shared";

const giveLimit = rateLimit({
	key: "admin.shadow-ban.give",
	max: 30,
	windowMs: 60_000,
});
const liftLimit = rateLimit({
	key: "admin.shadow-ban.lift",
	max: 30,
	windowMs: 60_000,
});

export const shadowBanRoutes = new Hono<AppEnv>()
	.get(
		"/users/:id/shadow-bans",
		describe({
			response: shadowBansResponse,
			summary: "A player's shadow bans, newest first",
		}),
		requireRole("mod"),
		validate("param", idParam),
		async (c) => {
			const target = await loadTarget(c.req.valid("param").id);
			return c.json(await listPlayerShadowBans(actorOf(c), target));
		}
	)
	.post(
		"/users/:id/shadow-bans",
		describe({
			errors: [
				{ code: "CANNOT_MODIFY_SELF", status: 400 },
				{ code: "NO_STEAM_ID", status: 400 },
				{ code: "SHADOW_BAN_TOO_LONG", status: 400 },
				{ code: "FORBIDDEN", status: 403 },
				{ code: "OUTSIDE_STAFF_SCOPE", status: 403 },
				{ code: "ALREADY_SHADOW_BANNED", status: 409 },
				{ code: "TARGET_IS_STAFF", status: 409 },
			],
			response: shadowBanGivenResponse,
			summary: "Shadow ban a player (they keep playing and are not told)",
		}),
		requireRole("mod"),
		giveLimit,
		idempotent(),
		validate("param", idParam),
		validate("json", shadowBanInputSchema),
		async (c) => {
			const { id } = c.req.valid("param");
			const target = await loadTarget(id);
			assertCanModerate(c, target);
			const { name, role, steamId } = target;
			if (!steamId) {
				throw new HttpError(400, "NO_STEAM_ID", "This user has no SteamID");
			}
			const ban = await giveShadowBan(
				actorOf(c),
				{ id, name, role, steamId },
				c.req.valid("json")
			);
			return c.json({ id: ban.id, ok: true as const });
		}
	)
	.post(
		"/shadow-bans/:id/lift",
		describe({
			errors: [
				{ code: "FORBIDDEN", status: 403 },
				{ code: "SHADOW_BAN_NOT_FOUND", status: 404 },
				{ code: "SHADOW_BAN_CHANGED", status: 409 },
				{ code: "SHADOW_BAN_ENDED", status: 409 },
			],
			response: shadowBanDoneResponse,
			summary: "Lift a shadow ban",
		}),
		requireRole("mod"),
		liftLimit,
		idempotent(),
		validate("param", idParam),
		validate("json", staffReasonSchema),
		async (c) => {
			await liftShadowBan(
				actorOf(c),
				c.req.valid("param").id,
				c.req.valid("json").reason
			);
			return c.json({ ok: true as const });
		}
	);
