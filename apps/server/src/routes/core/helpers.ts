// Helper levels (#178): your own level, whom you thanked, and a newcomer's
// thanks to a player who helped them. The rules are in
// services/helpers/thanks.ts; the level on a profile comes with the profile.
import {
	type HelpersOverview,
	helpersOverviewSchema,
	thankHelperSchema,
} from "@hype/contracts/helpers";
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
import type { UserSearchHit } from "../../services/core/search";
import { helpersOverview, thankHelper } from "../../services/helpers/thanks";

export const helpersRoutes = new Hono<AppEnv>()
	/** GET /api/core/helpers */
	.get(
		"/",
		describe({
			response: helpersOverviewSchema,
			summary: "Your helper level, whom you thanked and whether you still can",
			tags: ["core"],
		}),
		requireUser,
		async (c) => {
			const body: HelpersOverview<UserSearchHit> = await helpersOverview(
				currentUser(c).id
			);
			return c.json(body);
		}
	)
	/** POST /api/core/helpers { steamId }: that player helped you. */
	.post(
		"/",
		describe({
			errors: [
				{ code: "SELF_THANKS", status: 400 },
				{ code: "NOT_A_NEWCOMER", status: 403 },
				{ code: "BLOCKED", status: 403 },
				{ code: "HELPER_BANNED", status: 403 },
				{ code: "SHARED_CONNECTION", status: 403 },
				{ code: "PLAYER_NOT_FOUND", status: 404 },
				{ code: "THANKED_YOU", status: 409 },
				{ code: "THANKS_LIMIT", status: 409 },
			],
			response: helpersOverviewSchema,
			summary: "Say that a player helped you as a newcomer",
			tags: ["core"],
		}),
		requireUser,
		rateLimit({ key: "core.helper-thanks", max: 20, windowMs: 60 * 60_000 }),
		idempotent(),
		validate("json", thankHelperSchema),
		async (c) => {
			const { id } = currentUser(c);
			await thankHelper({
				newcomer: id,
				steamId: c.req.valid("json").steamId,
			});
			const body: HelpersOverview<UserSearchHit> = await helpersOverview(id);
			return c.json(body);
		}
	);
