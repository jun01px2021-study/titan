// Auto seed for the launcher (#1691), a signed-in player.
//   POST /api/servers/auto-seed/next  { current, pings } → AutoSeedAnswer
//   POST /api/servers/auto-seed/stop  → { ok: true }
// The game servers have their own routes: ../game/domains/server-hop.ts.
import {
	autoSeedAnswerSchema,
	autoSeedNextInputSchema,
} from "@hype/contracts/auto-seed";
import { mongoose } from "@hype/db";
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
import {
	nextAutoSeed,
	stopAutoSeed,
} from "../../services/servers/auto-seed/service";

export const autoSeedRoutes = new Hono<AppEnv>()
	.post(
		"/next",
		describe({
			response: autoSeedAnswerSchema,
			summary: "The server that needs me most (Auto seed)",
		}),
		requireUser,
		rateLimit({ key: "servers.autoSeed", max: 120, windowMs: 60 * 60_000 }),
		validate("json", autoSeedNextInputSchema),
		async (c) => {
			const { answer } = await nextAutoSeed({
				...c.req.valid("json"),
				source: "launcher",
				userId: new mongoose.Types.ObjectId(currentUser(c).id),
			});
			return c.json(answer);
		}
	)
	.post(
		"/stop",
		describe({
			response: z.object({ ok: z.literal(true) }),
			summary: "Stop Auto seed",
		}),
		requireUser,
		rateLimit({ key: "servers.autoSeedStop", max: 120, windowMs: 60 * 60_000 }),
		async (c) => {
			await stopAutoSeed(
				new mongoose.Types.ObjectId(currentUser(c).id),
				"launcher"
			);
			return c.json({ ok: true as const });
		}
	);
