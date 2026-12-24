// Community votes waiting for staff (/admin/workshop-reviews/votes, #393).
// Mounted at /api/admin by ../admin.ts. Accepting and closing one use the
// vote's own routes (../workshop/votes.ts).
//
//   GET /community-votes?category&cursor&limit  mod  not reviewed yet, oldest first
import { communityVoteQueueResponse } from "@hype/contracts/community-votes";
import { VOTE_CATEGORIES } from "@hype/db";
import { cursorQuerySchema } from "@hype/db/lib/pagination";
import { Hono } from "hono";
import { z } from "zod";

import { type AppEnv, requireRole, validate } from "../../lib/http";
import { describe } from "../../lib/route-meta";
import { listPendingVotes } from "../../services/workshop/vote-queue";

const listQuery = cursorQuerySchema.extend({
	category: z.enum(VOTE_CATEGORIES).optional(),
});

export const communityVoteRoutes = new Hono<AppEnv>().get(
	"/community-votes",
	describe({
		errors: [{ code: "INVALID_CURSOR", status: 400 }],
		response: communityVoteQueueResponse,
		summary: "Community votes waiting for review, oldest first",
	}),
	requireRole("mod"),
	validate("query", listQuery),
	async (c) => c.json(await listPendingVotes(c.req.valid("query")))
);
