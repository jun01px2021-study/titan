// How far the player has read each chat channel (titantf/titan#2155).
//
//   PUT /reads {reads: [{channel, readAt}]}   sent now and then by a browser
//
// The marks come back with GET /channels and GET /channels/:channel.
import { chatReadsBodySchema } from "@hype/contracts/chat-reads";
import { Hono } from "hono";
import { z } from "zod";

import {
	type AppEnv,
	currentUser,
	rateLimit,
	requireUser,
	validate,
} from "../../lib/http";
import { describe } from "../../lib/route-meta";
import { saveReads } from "../../services/chat/reads";
import { ok } from "./context";

export const readRoutes = new Hono<AppEnv>().put(
	"/reads",
	describe({
		response: z.object({ ok: z.literal(true) }),
		summary: "Save how far the viewer has read each channel",
		tags: ["chat"],
	}),
	requireUser,
	rateLimit({ key: "chat.reads", max: 20, windowMs: 60_000 }),
	validate("json", chatReadsBodySchema),
	async (c) => {
		await saveReads(currentUser(c).id, c.req.valid("json").reads);
		return c.json(ok);
	}
);
