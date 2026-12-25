// The Hunt (#387): nine cards hidden on the game servers. Mounted at /api/hunt
// by ../index.ts. Staff routes are in ../admin/hunts.ts.
//
//   GET  /       public  the hunt that runs, else the last one, and the next
//   GET  /mine   user    which of its cards I hold, and until when
//   POST /claim  user    I hold all nine: take the win
import {
	HUNT_CARDS_MISSING,
	HUNT_OVER,
	huntAnswerSchema,
	huntClaimInputSchema,
	huntClaimResultSchema,
	huntMineSchema,
} from "@hype/contracts/hunt";
import { Hono } from "hono";

import {
	type AppEnv,
	cacheFor,
	currentProfile,
	rateLimit,
	requireUser,
	validate,
} from "../../lib/http";
import { idempotent } from "../../lib/idempotency";
import { describe } from "../../lib/route-meta";
import { claimHunt } from "../../services/hunt/claim";
import { myHunt, publicHunt } from "../../services/hunt/view";
import { me } from "../inventory/shared";

const TAGS = ["hunt"];

const claimLimit = rateLimit({
	key: "hunt.claim",
	max: 20,
	windowMs: 60_000,
});

export const huntRoutes = new Hono<AppEnv>()
	.get(
		"/",
		describe({
			response: huntAnswerSchema,
			summary:
				"The hunt that runs, else the last one, and when the next starts",
			tags: TAGS,
		}),
		async (c) => {
			cacheFor(c, 5);
			return c.json(await publicHunt());
		}
	)
	.get(
		"/mine",
		describe({
			response: huntMineSchema,
			summary: "The cards of the running hunt I hold",
			tags: TAGS,
		}),
		requireUser,
		async (c) => c.json(await myHunt(currentProfile(c).userId))
	)
	.post(
		"/claim",
		describe({
			errors: [
				{ code: "NOT_FOUND", status: 404 },
				{ code: HUNT_CARDS_MISSING, status: 409 },
				{ code: HUNT_OVER, status: 409 },
			],
			response: huntClaimResultSchema,
			summary: "Win the hunt with all nine cards",
			tags: TAGS,
		}),
		requireUser,
		claimLimit,
		idempotent(),
		validate("json", huntClaimInputSchema),
		async (c) => c.json(await claimHunt(me(c), c.req.valid("json").hunt))
	);
