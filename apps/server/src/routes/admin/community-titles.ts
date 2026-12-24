// Community titles on the admin player page (/admin/users/:id, #192): Community
// Manager, Map Designer... Reads are mod+ like the page. Giving one, taking it
// back and adding a title to the list are for root, who manages the staff
// roles too; each asks for a reason, which goes in the staff log. A title is a
// label: it changes no role and opens nothing.
import { staffReasonSchema } from "@hype/contracts/admin";
import {
	communityTitleInputSchema,
	communityTitleParamSchema,
	communityTitleSchema,
	playerCommunityTitlesSchema,
} from "@hype/contracts/community-titles";
import { Hono } from "hono";

import { type AppEnv, requireRole, validate } from "../../lib/http";
import { idempotent } from "../../lib/idempotency";
import { describe } from "../../lib/route-meta";
import {
	addCommunityTitle,
	giveCommunityTitle,
	playerCommunityTitles,
	takeCommunityTitle,
} from "../../services/titles/community-titles";
import {
	actorOf,
	assertCanModerate,
	idParam,
	loadTarget,
	targetLabel,
} from "./shared";

const titleParams = idParam.extend(communityTitleParamSchema.shape);

export const communityTitleRoutes = new Hono<AppEnv>()
	/** POST /api/admin/community-titles { color, name, reason } (root). */
	.post(
		"/community-titles",
		describe({
			response: communityTitleSchema,
			summary: "Add a community title to the list (root)",
		}),
		requireRole("root"),
		idempotent(),
		validate("json", communityTitleInputSchema),
		async (c) =>
			c.json(
				await addCommunityTitle({ ...c.req.valid("json"), by: actorOf(c) })
			)
	)
	/** GET /api/admin/users/:id/community-titles (mod+). */
	.get(
		"/users/:id/community-titles",
		describe({
			response: playerCommunityTitlesSchema,
			summary: "Community titles, and which ones a user holds",
		}),
		requireRole("mod"),
		validate("param", idParam),
		async (c) => {
			const { id } = c.req.valid("param");
			await loadTarget(id);
			return c.json(await playerCommunityTitles(id));
		}
	)
	/** PUT /api/admin/users/:id/community-titles/:title { reason } (root). */
	.put(
		"/users/:id/community-titles/:title",
		describe({
			response: playerCommunityTitlesSchema,
			summary: "Give a user a community title (root)",
		}),
		requireRole("root"),
		idempotent(),
		validate("param", titleParams),
		validate("json", staffReasonSchema),
		async (c) => {
			const { id, title } = c.req.valid("param");
			const target = await loadTarget(id);
			assertCanModerate(c, target);
			await giveCommunityTitle({
				...c.req.valid("json"),
				by: actorOf(c),
				target: {
					id,
					label: targetLabel(target, id),
					steamId: target.steamId,
				},
				title,
			});
			return c.json(await playerCommunityTitles(id));
		}
	)
	/** DELETE /api/admin/users/:id/community-titles/:title { reason } (root). */
	.delete(
		"/users/:id/community-titles/:title",
		describe({
			response: playerCommunityTitlesSchema,
			summary: "Take a community title back from a user (root)",
		}),
		requireRole("root"),
		idempotent(),
		validate("param", titleParams),
		validate("json", staffReasonSchema),
		async (c) => {
			const { id, title } = c.req.valid("param");
			const target = await loadTarget(id);
			assertCanModerate(c, target);
			await takeCommunityTitle({
				...c.req.valid("json"),
				by: actorOf(c),
				target: {
					id,
					label: targetLabel(target, id),
					steamId: target.steamId,
				},
				title,
			});
			return c.json(await playerCommunityTitles(id));
		}
	);
