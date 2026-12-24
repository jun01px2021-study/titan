// Work package: Mileage (#326), loyalty points for days played. Mounted at
// /api/mileage by ./index.ts. All of it is the player's own.
//
//   GET  /                         user  balance, today, anniversary, rewards
//   GET  /entries?cursor=&limit=   user  the ledger, newest first
//   POST /rewards/:itemId/claim    user  spend Mileage on a look (Idempotency-Key)
import { flairItemIdSchema } from "@hype/contracts/flair";
import {
	mileageClaimSchema,
	mileageEntriesSchema,
	mileageSummarySchema,
} from "@hype/contracts/mileage-api";
import { cursorQuerySchema } from "@hype/db/lib/pagination";
import { type Context, Hono } from "hono";
import { z } from "zod";

import {
	type AppEnv,
	currentProfile,
	rateLimit,
	requireUser,
	validate,
} from "../lib/http";
import { idempotent } from "../lib/idempotency";
import { describe } from "../lib/route-meta";
import { claimMileageReward } from "../services/mileage/claim";
import type { MileagePlayer } from "../services/mileage/settle";
import { mileageEntries, mileageSummary } from "../services/mileage/views";
import { requestKey } from "./commerce/common";

const readLimit = rateLimit({
	key: "mileage.read",
	max: 60,
	store: "memory",
	windowMs: 60_000,
});

const claimLimit = rateLimit({
	key: "mileage.claim",
	max: 30,
	windowMs: 60_000,
});

const playerOf = (c: Context<AppEnv>): MileagePlayer => {
	const { steamId, userId } = currentProfile(c);
	return { steamId, userId };
};

export const mileageRoutes = new Hono<AppEnv>()
	/** GET /api/mileage → { balance, today, anniversary, rewards }. */
	.get(
		"/",
		describe({
			response: mileageSummarySchema,
			summary: "Your Mileage: balance, today, next anniversary and rewards",
			tags: ["mileage"],
		}),
		requireUser,
		readLimit,
		async (c) => c.json(await mileageSummary(playerOf(c)))
	)
	/** GET /api/mileage/entries → { items, nextCursor }. */
	.get(
		"/entries",
		describe({
			errors: [{ code: "INVALID_CURSOR", status: 400 }],
			response: mileageEntriesSchema,
			summary: "Every change of your Mileage, newest first",
			tags: ["mileage"],
		}),
		requireUser,
		readLimit,
		validate("query", cursorQuerySchema),
		async (c) => c.json(await mileageEntries(playerOf(c), c.req.valid("query")))
	)
	/** POST /api/mileage/rewards/:itemId/claim → { balance, cost, itemId }. */
	.post(
		"/rewards/:itemId/claim",
		describe({
			errors: [
				{ code: "MILEAGE_REWARD_NOT_FOUND", status: 404 },
				{ code: "MILEAGE_REWARD_OWNED", status: 409 },
				{ code: "NOT_ENOUGH_MILEAGE", status: 400 },
				{ code: "IDEMPOTENCY_KEY_REQUIRED", status: 400 },
			],
			response: mileageClaimSchema,
			summary: "Claim a look for Mileage",
			tags: ["mileage"],
		}),
		requireUser,
		claimLimit,
		idempotent(),
		validate("param", z.object({ itemId: flairItemIdSchema })),
		async (c) =>
			c.json(
				await claimMileageReward(
					playerOf(c),
					c.req.valid("param").itemId,
					requestKey(c)
				)
			)
	);
