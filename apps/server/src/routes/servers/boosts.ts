// Server boosts (titantf/titan#429): Titan+ members put 2 boosts on servers.
//   GET  /api/servers/boosts              every boosted server and who boosts it
//   GET  /api/servers/boosts/me           my boosts, and the servers to pick from
//   PUT  /api/servers/boosts/slots/:slot  { serverId } place it; null removes it
//   POST /api/servers/boosts/:id/remove   { reason } staff take one off
// Contracts: @hype/contracts/server-boosts.
import { staffReasonSchema } from "@hype/contracts/admin";
import {
	myServerBoostsSchema,
	serverBoostListSchema,
	serverBoostSlotSchema,
	setServerBoostSchema,
} from "@hype/contracts/server-boosts";
import { mongoose } from "@hype/db";
import { Hono } from "hono";
import { z } from "zod";

import {
	type AppContext,
	type AppEnv,
	currentUser,
	objectId,
	rateLimit,
	requireRole,
	requireUser,
	validate,
} from "../../lib/http";
import { idempotent } from "../../lib/idempotency";
import { describe } from "../../lib/route-meta";
import { staffActorOf } from "../../lib/staff-audit";
import {
	boostedServersNow,
	myServerBoosts,
} from "../../services/servers/boosts/read";
import {
	removeServerBoost,
	setServerBoost,
} from "../../services/servers/boosts/write";
import { assertNotBanned } from "../chat/context";

const userIdOf = (c: AppContext) =>
	new mongoose.Types.ObjectId(currentUser(c).id);

export const boostsRoutes = new Hono<AppEnv>()
	.get(
		"/",
		describe({
			response: serverBoostListSchema,
			summary: "Boosted servers and who boosts them",
		}),
		async (c) => c.json(await boostedServersNow())
	)
	.get(
		"/me",
		describe({
			response: myServerBoostsSchema,
			summary: "My server boosts",
		}),
		requireUser,
		async (c) => c.json(await myServerBoosts(userIdOf(c)))
	)
	.put(
		"/slots/:slot",
		describe({
			errors: [
				{ code: "PLUS_REQUIRED", status: 403 },
				{
					code: "BOOST_WAIT",
					description: "Placed less than 7 days ago",
					status: 409,
				},
			],
			response: myServerBoostsSchema,
			summary: "Place, move or remove one of my server boosts",
		}),
		requireUser,
		rateLimit({ key: "servers.boost", max: 60, windowMs: 60 * 60_000 }),
		idempotent({ required: false }),
		validate("param", serverBoostSlotSchema),
		validate("json", setServerBoostSchema),
		async (c) => {
			const { slot } = c.req.valid("param");
			const { serverId } = c.req.valid("json");
			const userId = userIdOf(c);
			if (serverId) {
				assertNotBanned(c);
			}
			await setServerBoost({
				serverId: serverId ? new mongoose.Types.ObjectId(serverId) : null,
				slot,
				userId,
			});
			return c.json(await myServerBoosts(userId));
		}
	)
	.post(
		"/:id/remove",
		describe({
			response: z.object({ ok: z.literal(true) }),
			summary: "Staff: take a boost off a server",
		}),
		requireRole("mod"),
		idempotent(),
		validate("param", z.object({ id: objectId })),
		validate("json", staffReasonSchema),
		async (c) => {
			await removeServerBoost({
				actor: staffActorOf(c),
				id: c.req.valid("param").id,
				reason: c.req.valid("json").reason,
			});
			return c.json({ ok: true as const });
		}
	);
