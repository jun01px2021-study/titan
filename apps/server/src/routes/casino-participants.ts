// Work package: lottery participants (titantf/titan#1227). Mounted at
// /api/casino by ./index.ts, next to ./casino.ts (same arcade gate).
//
//   GET /lottery/:id/participants   public  who is in a lottery round
//                                           (tickets and item value each,
//                                           the most put in first) and a
//                                           drawn round's winner and prize
import { lotteryParticipantsSchema } from "@hype/contracts/lottery-participants";
import { Hono } from "hono";
import { z } from "zod";

import {
	type AppEnv,
	cacheFor,
	notFound,
	objectId,
	rateLimit,
	validate,
} from "../lib/http";
import { describe } from "../lib/route-meta";
import { lotteryParticipants } from "../services/casino/lottery-participants";

// One read per lottery view or opened round, mostly from the server copy;
// signed out, it counts per address.
const participantsLimit = rateLimit({
	key: "casino.lottery.participants",
	max: 60,
	store: "memory",
	windowMs: 60_000,
});

export const lotteryParticipantsRoutes = new Hono<AppEnv>()
	/**
	 * GET /api/casino/lottery/:id/participants. Signed out it is cached
	 * publicly (the same for everyone); signed in it marks the viewer's row and
	 * unmasks their own private profile, so it is not cached.
	 */
	.get(
		"/lottery/:id/participants",
		describe({
			errors: [{ code: "NOT_FOUND", status: 404 }],
			response: lotteryParticipantsSchema,
			summary:
				"Players in a lottery round: tickets and item value each, the most put in first, and a drawn round's winner and prize. Private profiles show as a private player.",
		}),
		validate("param", z.object({ id: objectId })),
		participantsLimit,
		async (c) => {
			const user = c.get("user");
			const res = await lotteryParticipants(
				c.req.valid("param").id,
				user ? { id: user.id, role: user.role } : null
			);
			if (!res) {
				throw notFound("Lottery not found.");
			}
			if (!user) {
				cacheFor(c, res.lottery.status === "drawn" ? 300 : 10);
			}
			return c.json(res);
		}
	);
