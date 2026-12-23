// Game domain router: hire (players hire each other as targets, #1758).
// Mounted by ../index.ts at /api/game/v1 behind the Bearer server-token
// middleware (`c.get("gameServer")`).
//
//   GET /hire    offers, questions and running jobs of the calling server
//                (`HireServerState`; empty on a server that is not an idle one)
import { HireServerState } from "@hype/game-contract";
import { Hono } from "hono";

import { describe } from "../../../lib/route-meta";
import { hireServerState } from "../../../services/game/hire";
import { type GameEnv, gameServer, perServerLimit } from "../auth";

export const hireGameRoutes = new Hono<GameEnv>().get(
	"/hire",
	describe({
		response: HireServerState,
		summary: "Hire offers and jobs of this server (for !farmmarket)",
		tags: ["game"],
	}),
	perServerLimit("game.hire", 120),
	async (c) => {
		c.header("cache-control", "no-store");
		return c.json(await hireServerState(gameServer(c)));
	}
);
