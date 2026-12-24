// Staff side of the weekly community goal (#1284), mounted at
// /api/challenges/community/admin. Admins; every change is audited.
//
//   GET  /          the numbers behind this week's goal and every next one
//   PUT  /week      { goal, reason }                      this week only
//   PUT  /pool/:id  { fixedGoal, sharePercent, reason }   from its next week on
//   PUT  /pool/:id/bonus  { bonus, reason }   the boost its goal unlocks (#335)
//   PUT  /overtime  { stages, reason }   the stages of Overtime, from the next week on (#1970)
import {
	communityGoalAdminSchema,
	communityOvertimeInputSchema,
	communityPoolBonusInputSchema,
	communityPoolGoalInputSchema,
	communityWeekGoalInputSchema,
} from "@hype/contracts/community-goals";
import { Hono } from "hono";
import { z } from "zod";

import {
	type AppEnv,
	objectId,
	rateLimit,
	requireRole,
	validate,
} from "../../lib/http";
import { idempotent } from "../../lib/idempotency";
import { describe } from "../../lib/route-meta";
import { staffActorOf } from "../../lib/staff-audit";
import {
	communityGoalAdmin,
	setOvertimeStages,
	setPoolBonus,
	setPoolGoal,
	setWeekGoal,
} from "../../services/challenges/community-goal-admin";

const TAGS = ["challenges"];
const idParam = z.object({ id: objectId });

const actionLimit = rateLimit({
	key: "challenges.community.staff",
	max: 30,
	windowMs: 60 * 1000,
});

export const communityAdminRoutes = new Hono<AppEnv>()
	.use(requireRole("admin"))
	.get(
		"/",
		describe({
			response: communityGoalAdminSchema,
			summary: "The numbers behind the weekly community goal",
			tags: TAGS,
		}),
		async (c) => c.json(await communityGoalAdmin())
	)
	.put(
		"/week",
		describe({
			response: communityGoalAdminSchema,
			summary: "Set the community goal of this week (audited)",
			tags: TAGS,
		}),
		actionLimit,
		idempotent(),
		validate("json", communityWeekGoalInputSchema),
		async (c) => c.json(await setWeekGoal(c.req.valid("json"), staffActorOf(c)))
	)
	.put(
		"/overtime",
		describe({
			response: communityGoalAdminSchema,
			summary:
				"Set the Overtime stages of the next community contracts (audited)",
			tags: TAGS,
		}),
		actionLimit,
		idempotent(),
		validate("json", communityOvertimeInputSchema),
		async (c) =>
			c.json(await setOvertimeStages(c.req.valid("json"), staffActorOf(c)))
	)
	.put(
		"/pool/:id",
		describe({
			response: communityGoalAdminSchema,
			summary: "Set a fixed goal or share for a community contract (audited)",
			tags: TAGS,
		}),
		actionLimit,
		idempotent(),
		validate("param", idParam),
		validate("json", communityPoolGoalInputSchema),
		async (c) =>
			c.json(
				await setPoolGoal(
					c.req.valid("param").id,
					c.req.valid("json"),
					staffActorOf(c)
				)
			)
	)
	.put(
		"/pool/:id/bonus",
		describe({
			response: communityGoalAdminSchema,
			summary: "Set the boost a community contract unlocks (audited)",
			tags: TAGS,
		}),
		actionLimit,
		idempotent(),
		validate("param", idParam),
		validate("json", communityPoolBonusInputSchema),
		async (c) =>
			c.json(
				await setPoolBonus(
					c.req.valid("param").id,
					c.req.valid("json"),
					staffActorOf(c)
				)
			)
	);
