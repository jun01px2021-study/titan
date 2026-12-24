// Work package: sponsored quests (daily contracts a sponsor pays for, #174).
// Mounted at /api/sponsored-quests by ./index.ts.
//
//   GET  /options       user     what I can sponsor as, my balance, why not
//   GET  /mine          user     my sponsored quests and their credits
//   POST /              user     send one to staff, its whole reward held
//   POST /:id/cancel    user     cancel mine, what nobody can earn comes back
//   /admin/*            mod      staff queue, approve, reject, take down
import {
	sponsoredQuestActionResultSchema,
	sponsoredQuestCreateResultSchema,
	sponsoredQuestCreateSchema,
	sponsoredQuestIdParamSchema,
	sponsoredQuestMineSchema,
	sponsoredQuestOptionsSchema,
} from "@hype/contracts/sponsored-quests";
import { Hono } from "hono";

import {
	type AppEnv,
	currentUser,
	rateLimit,
	requireUser,
	validate,
} from "../lib/http";
import { idempotent } from "../lib/idempotency";
import { describe } from "../lib/route-meta";
import { proposeSponsoredQuest } from "../services/sponsored-quests/create";
import { SPONSORED_QUEST_ERRORS as E } from "../services/sponsored-quests/errors";
import {
	mySponsoredQuests,
	sponsoredQuestOptions,
} from "../services/sponsored-quests/read";
import { cancelSponsoredQuest } from "../services/sponsored-quests/review";
import { sponsoredQuestAdminRoutes } from "./sponsored-quests/admin";

const TAGS = ["sponsored-quests"];

const createLimit = rateLimit({
	key: "sponsored-quests.create",
	max: 10,
	windowMs: 60 * 60 * 1000,
});
const cancelLimit = rateLimit({
	key: "sponsored-quests.cancel",
	max: 20,
	windowMs: 60 * 60 * 1000,
});

export const sponsoredQuestRoutes = new Hono<AppEnv>()
	.route("/admin", sponsoredQuestAdminRoutes)
	.get(
		"/options",
		describe({
			response: sponsoredQuestOptionsSchema,
			summary: "What I can sponsor a quest as, and why not",
			tags: TAGS,
		}),
		requireUser,
		async (c) => c.json(await sponsoredQuestOptions(currentUser(c).id))
	)
	.get(
		"/mine",
		describe({
			response: sponsoredQuestMineSchema,
			summary: "My sponsored quests and their credits",
			tags: TAGS,
		}),
		requireUser,
		async (c) => c.json(await mySponsoredQuests(currentUser(c).id))
	)
	.post(
		"/",
		describe({
			errors: [
				E.invalid,
				E.notEligible,
				E.openLimit,
				E.dailyLimit,
				E.insufficientFunds,
			],
			response: sponsoredQuestCreateResultSchema,
			status: 201,
			summary: "Send a sponsored quest to staff (its whole reward is held)",
			tags: TAGS,
		}),
		requireUser,
		createLimit,
		idempotent(),
		validate("json", sponsoredQuestCreateSchema),
		async (c) =>
			c.json(
				await proposeSponsoredQuest(currentUser(c).id, c.req.valid("json")),
				201
			)
	)
	.post(
		"/:id/cancel",
		describe({
			errors: [E.notFound, E.wrongState],
			response: sponsoredQuestActionResultSchema,
			summary: "Cancel my sponsored quest (credits nobody can earn come back)",
			tags: TAGS,
		}),
		requireUser,
		cancelLimit,
		idempotent(),
		validate("param", sponsoredQuestIdParamSchema),
		async (c) =>
			c.json(
				await cancelSponsoredQuest(c.req.valid("param").id, currentUser(c).id)
			)
	);
