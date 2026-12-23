// Game domain router: the console lines of a game server (server-admin domain,
// titantf/titan#1748; contract packages/game-contract/src/domains/server-console.ts).
// Mounted by ../index.ts at /api/game/v1 behind the Bearer server-token
// middleware; a server only adds to its own console.
//
//   POST /server/console   a batch of lines from game/server/console-feed.py
import { ServerConsoleBody, ServerConsoleResponse } from "@hype/game-contract";
import { Hono } from "hono";

import { validate } from "../../../lib/http";
import { logEvent } from "../../../lib/request-log";
import { describe } from "../../../lib/route-meta";
import { recordConsoleBatch } from "../../../services/servers/console/store";
import { flushConsoleWebhook } from "../../../services/servers/console/webhook";
import { type GameEnv, gameServer, perServerLimit } from "../auth";

export const serverConsoleGameRoutes = new Hono<GameEnv>().post(
	"/server/console",
	describe({
		response: ServerConsoleResponse,
		summary: "Add console lines of the calling server (cleaned, then stored)",
		tags: ["game"],
	}),
	perServerLimit("game.server.console", 90),
	validate("json", ServerConsoleBody),
	async (c) => {
		const serverId = gameServer(c)._id;
		const { nextMs } = await recordConsoleBatch(serverId, c.req.valid("json"));
		// Discord may be slow; the feed does not wait for it.
		flushConsoleWebhook(serverId).catch((error: unknown) =>
			logEvent("warn", { action: "console.webhook_failed" }, error)
		);
		return c.json(ServerConsoleResponse.parse({ nextMs, ok: true }));
	}
);
