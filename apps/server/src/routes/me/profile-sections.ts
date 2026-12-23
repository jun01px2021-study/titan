// /api/me/profile-sections: the order of the sections in the left column of
// the signed-in player's profile (#1613). Shapes and the default order are
// @hype/contracts/profile-sections; the order is read with the profile, in
// GET /api/social/profiles/:steamId (`sectionOrder`).
//
//   PUT  /    body { order: [...ids] } (none: the default order)  signed in
//
// The route acts on the session's own account: it takes no user id.

import {
	PROFILE_SECTIONS,
	type ProfileSectionsSettings,
} from "@hype/contracts/profile-sections";
import { Hono } from "hono";
import { z } from "zod";

import {
	type AppEnv,
	currentUser,
	rateLimit,
	requireUser,
	validate,
} from "../../lib/http";
import { idempotent } from "../../lib/idempotency";
import { describe } from "../../lib/route-meta";
import { saveProfileSections } from "../../services/social/profile-sections";

const settingsSchema = z.object({
	order: z
		.array(z.string())
		.describe("Your order; empty means the default order"),
});

const saveSchema = z.strictObject({
	order: z.array(z.enum(PROFILE_SECTIONS)).max(PROFILE_SECTIONS.length),
});

export const profileSectionsRoutes = new Hono<AppEnv>().put(
	"/",
	describe({
		description:
			"Replaces the order of the sections under the Playing card of your profile, for everyone who opens it. Name each section once. None is the default order. A section you leave out stands after the one it follows by default. A repeat is 400 VALIDATION_ERROR and saves nothing.",
		errors: [
			{ code: "VALIDATION_ERROR", status: 400 },
			{ code: "RATE_LIMITED", status: 429 },
		],
		response: settingsSchema,
		summary: "Save the order of your profile's sections",
		tags: ["me"],
	}),
	requireUser,
	rateLimit({
		key: "me.profile-sections.write",
		max: 120,
		store: "mongo",
		windowMs: 60 * 60_000,
	}),
	idempotent({ required: false }),
	validate("json", saveSchema),
	async (c) => {
		const body: ProfileSectionsSettings = await saveProfileSections(
			currentUser(c).id,
			c.req.valid("json").order
		);
		return c.json(body);
	}
);
