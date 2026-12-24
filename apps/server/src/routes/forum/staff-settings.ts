// The forum's staff settings (#451), mounted in ./staff.ts:
//
// GET /settings   mod: after how many days a quiet thread is archived
// PUT /settings   admin: { archiveDays, reason }
import {
	forumSettingsInputSchema,
	forumSettingsResponseSchema,
} from "@hype/contracts/forum-archive";
import { Hono } from "hono";

import { type AppEnv, rateLimit, requireRole, validate } from "../../lib/http";
import { idempotent } from "../../lib/idempotency";
import { describe } from "../../lib/route-meta";
import {
	forumSettingsView,
	saveForumSettings,
} from "../../services/forum/settings";
import { actorOf } from "../admin/shared";

const TAGS = ["forum"];

export const forumStaffSettingsRoutes = new Hono<AppEnv>()
	.get(
		"/settings",
		describe({
			response: forumSettingsResponseSchema,
			summary: "After how many days a quiet forum thread is archived (mod)",
			tags: TAGS,
		}),
		async (c) => c.json(await forumSettingsView())
	)
	.put(
		"/settings",
		describe({
			response: forumSettingsResponseSchema,
			summary: "Change when quiet forum threads are archived (admin)",
			tags: TAGS,
		}),
		requireRole("admin"),
		rateLimit({ key: "forum.staff.settings", max: 30, windowMs: 60_000 }),
		idempotent(),
		validate("json", forumSettingsInputSchema),
		async (c) =>
			c.json(await saveForumSettings(actorOf(c), c.req.valid("json")))
	);
