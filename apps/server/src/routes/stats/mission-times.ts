// The MvM records (#1443). Mounted on /api/stats/leaderboards by ../stats.ts.
import type { PlayerRef } from "@hype/contracts/stats";
import { Hono } from "hono";

import { type AppEnv, validate } from "../../lib/http";
import { describe } from "../../lib/route-meta";
import { missionTimesList } from "../../services/stats/mission-records";
import { missionTimesBoard } from "../../services/stats/mission-times";
import {
	missionsQuery,
	missionTimesListResponse,
	missionTimesQuery,
	missionTimesResponse,
} from "./schemas";
import { publicCache, SCOPE_ERRORS, withNameTags } from "./shared";

/** Tag chips and marks, once per player card (a card is shared by its rows). */
const withTeamTags = (players: PlayerRef[]) =>
	withNameTags(players.map((player) => ({ player })));

export const missionTimeRoutes = new Hono<AppEnv>()
	/** GET /missions?map=mvm_coaltown: the missions with their best times. */
	.get(
		"/missions",
		describe({
			description:
				"With `map` its missions, the ones with a ranked time first; without it every mission with a ranked time, the most played first. `maps` is every map with missions. A map without missions is an empty list. Only ranked runs count: no cheats, skipped waves, staff help, extra cash or changed settings, and started at wave 1. The runs of a mission: /api/stats/leaderboards/missions/board.",
			errors: SCOPE_ERRORS,
			response: missionTimesListResponse,
			summary: "MvM missions with their best times",
			tags: ["stats"],
		}),
		validate("query", missionsQuery),
		async (c) => {
			const { map } = c.req.valid("query");
			const body = await missionTimesList(map);
			publicCache(c);
			return c.json(body);
		}
	)
	/** GET /missions/board?mission=mvm_coaltown_advanced&team=1&x1000=1&season=2 */
	.get(
		"/missions/board",
		describe({
			description:
				"The best time of each team on one MvM mission, faster first, then the earlier run, and in `waves` the best time of each wave. The time is the won waves added up, so breaks and lost tries do not count; `lostTries` says how many tries were lost. Only ranked runs count, see /api/stats/leaderboards/missions. x1000 is a difficulty of its own, with its own board. `waveTimes` has the waves of a run. A player whose `wavesPlayed` is below the run's `waves` joined midway. `stars` and `creditGrade` are only on what was saved with them. `older` has the runs from before the ranked rules, apart from the board.",
			errors: [...SCOPE_ERRORS, { code: "NOT_FOUND", status: 404 }],
			response: missionTimesResponse,
			summary: "Fastest teams on an MvM mission (top 25), and on each wave",
			tags: ["stats"],
		}),
		validate("query", missionTimesQuery),
		async (c) => {
			const { x1000, ...wanted } = c.req.valid("query");
			const body = await missionTimesBoard(
				{ ...wanted, x1000: x1000 === undefined ? undefined : x1000 === "1" },
				withTeamTags
			);
			publicCache(c);
			return c.json(body);
		}
	);
