// Game domain router: presentation-gamemodes — owned by the presentation-gamemodes domain (docs/game/ARCHITECTURE.md
// §15.2). Mounted by ../index.ts at /api/game/v1 behind the Bearer server-token
// middleware (`c.get("gameServer")`).
//
//   GET /dodgeball/records                         season 2 world record speed + top SR (legacy T_TopSpeed)
//   GET /dodgeball/leaderboard?metric&season&page  top players, 6 per page (legacy dodgeball/top.sp)
//   GET /legends                                   the legends awake now (Defeat the 7 Legends; titan-legends polls it)
//                                                  and the scheduled raids (#383, services/legends/raid-schedule.ts)
//   GET /legend-loot/:legendId                     who got what when a legend fell (#863, ./legends-loot.ts)
import {
	DodgeballLeaderboardQuery,
	LegendsGameResponseSchema,
} from "@hype/game-contract";
import { Hono } from "hono";

import { validate } from "../../../lib/http";
import { describe } from "../../../lib/route-meta";
import {
	dodgeballLeaderboard,
	dodgeballRecords,
} from "../../../services/game/presentation-gamemodes/dodgeball";
import { raidScheduleFor } from "../../../services/legends/raid-schedule";
import { gameLegends } from "../../../services/legends/read";
import { type GameEnv, perServerLimit } from "../auth";
import { legendLootGameRoutes } from "./legends-loot";

export const presentationGamemodesGameRoutes = new Hono<GameEnv>()
	.get(
		"/dodgeball/records",
		perServerLimit("game.dodgeball.records", 120),
		async (c) => c.json(await dodgeballRecords())
	)
	.get(
		"/dodgeball/leaderboard",
		perServerLimit("game.dodgeball.leaderboard", 240),
		validate("query", DodgeballLeaderboardQuery),
		async (c) => c.json(await dodgeballLeaderboard(c.req.valid("query")))
	)
	.get(
		"/legends",
		describe({
			response: LegendsGameResponseSchema,
			summary:
				"The legends awake now, with their loadout and the shared pool left",
			tags: ["game"],
		}),
		perServerLimit("game.legends", 120),
		async (c) => {
			// Scheduled raids (#383): this server's, then the others'.
			const [legends, raids] = await Promise.all([
				gameLegends(),
				raidScheduleFor(c.get("gameServer").address),
			]);
			return c.json({ ...legends, raids });
		}
	)
	.route("/legend-loot", legendLootGameRoutes);
