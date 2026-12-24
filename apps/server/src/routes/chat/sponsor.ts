// The labelled sponsor line above the message box of the chat page
// (titantf/titan#99, #953).
//
//   GET  /api/chat/sponsor        the line, or null when none runs, and for
//                                 signed-out visitors, Titan+ members and
//                                 players under 18
//   POST /api/chat/sponsor/count  the page showed it, or the viewer opened it:
//                                 adds one to that day's number, nothing about
//                                 the viewer is kept
import { sponsorCountSchema } from "@hype/contracts/ad-earnings";
import { sponsorSlotSchema } from "@hype/contracts/sponsor-lines";
import { Hono } from "hono";
import { z } from "zod";

import { ageBracketOf } from "../../lib/age-gate";
import {
	type AppContext,
	type AppEnv,
	rateLimit,
	requireUser,
	validate,
} from "../../lib/http";
import { idempotent } from "../../lib/idempotency";
import { describe } from "../../lib/route-meta";
import { countSiteSponsorLine } from "../../services/ads/counts";
import { sponsorLineFor } from "../../services/chat/sponsor-lines";
import { viewerOf } from "./context";

/** Who sees no line, or null for a signed-out visitor. */
function sponsorViewer(c: AppContext) {
	const viewer = viewerOf(c);
	return (
		viewer && {
			ageBracket: ageBracketOf(c.get("user")),
			plusUntil: viewer.plusUntil,
		}
	);
}

export const sponsorRoutes = new Hono<AppEnv>()
	.get(
		"/sponsor",
		describe({
			response: sponsorSlotSchema,
			summary: "The chat page's sponsor line for this viewer, or null",
		}),
		async (c) => {
			c.header("cache-control", "no-store");
			const viewer = sponsorViewer(c);
			const line = viewer ? await sponsorLineFor("site", viewer) : null;
			return c.json({ line });
		}
	)
	.post(
		"/sponsor/count",
		describe({
			response: z.object({ counted: z.boolean() }),
			summary: "Count the chat page's sponsor line as shown or opened",
		}),
		requireUser,
		rateLimit({
			key: "chat.sponsor.count",
			max: 30,
			store: "memory",
			windowMs: 60_000,
		}),
		idempotent({ required: false }),
		validate("json", sponsorCountSchema),
		async (c) => {
			const viewer = sponsorViewer(c);
			const counted =
				viewer !== null &&
				(await countSiteSponsorLine(viewer, c.req.valid("json")));
			return c.json({ counted });
		}
	);
