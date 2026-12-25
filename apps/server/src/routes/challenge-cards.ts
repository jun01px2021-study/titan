// Challenge cards players make in the game (#111). Making, playing and rating
// happens in the game; the website has the staff side only, for moderators and
// above. Removing goes through logStaffAction.
//
//   GET  /admin?tab=open|removed   every card, newest first
//   POST /admin/:id/remove         { reason }
import { staffReasonSchema } from "@hype/contracts/admin";
import {
	cardAdminListSchema,
	cardAdminQuerySchema,
	cardIdParamSchema,
	cardRemovedSchema,
} from "@hype/contracts/challenge-cards";
import { Hono } from "hono";

import { type AppEnv, rateLimit, requireAccess, validate } from "../lib/http";
import { idempotent } from "../lib/idempotency";
import { describe } from "../lib/route-meta";
import { staffActorOf } from "../lib/staff-audit";
import { CARD_ERRORS as E } from "../services/challenge-cards/errors";
import { adminCards, removeCard } from "../services/challenge-cards/staff";

const TAGS = ["challenge-cards"];

const actionLimit = rateLimit({
	key: "challenge-cards.staff",
	max: 60,
	windowMs: 60 * 1000,
});

const admin = new Hono<AppEnv>()
	.use(requireAccess("challengeCards"))
	.get(
		"/",
		describe({
			response: cardAdminListSchema,
			summary: "Challenge cards of players, open or removed",
			tags: TAGS,
		}),
		validate("query", cardAdminQuerySchema),
		async (c) => c.json(await adminCards(c.req.valid("query")))
	)
	.post(
		"/:id/remove",
		describe({
			errors: [E.notFound],
			response: cardRemovedSchema,
			summary: "Remove a challenge card for everyone",
			tags: TAGS,
		}),
		actionLimit,
		idempotent(),
		validate("param", cardIdParamSchema),
		validate("json", staffReasonSchema),
		async (c) =>
			c.json(
				await removeCard(
					staffActorOf(c),
					c.req.valid("param").id,
					c.req.valid("json").reason
				)
			)
	);

export const challengeCardsRoutes = new Hono<AppEnv>().route("/admin", admin);
