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
} from "./mission-schemas";
import { publicCache, SCOPE_ERRORS, withNameTags } from "./shared";

/** Tag chips and marks, once per player card (a card is shared by its rows). */
const withTeamTags = (players: PlayerRef[]) =>
	withNameTags(players.map((player) => ({ player })));

/** A 0 or 1 of the address; without it the board picks. */
const onOff = (value: "0" | "1" | undefined): boolean | undefined =>
	value === undefined ? undefined : value === "1";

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
	/** GET /missions/board?mission=mvm_coaltown&team=1&x1000=1&extended=1 */
	.get(
		"/missions/board",
		describe({
			description:
				"The best time of each team on one MvM mission, faster first, then the earlier run, and in `waves` the best time of each wave. The time is the won waves added up, so breaks and lost tries do not count; `lostTries` says how many tries were lost. Only ranked runs count, see /api/stats/leaderboards/missions. x1000 is a difficulty of its own, with its own board; so are runs with the extended upgrades. `waveTimes` has the waves of a run. A player whose `wavesPlayed` is below the run's `waves` joined midway. `stars` and `creditGrade` are only on what was saved with them. `older` has the runs from before the ranked rules, apart from the board. `invalid=1` adds the runs that do not count, with the reason. `versions` on a run are the weapon lists it was played on; `version` shows the best times of one version.",
			errors: [...SCOPE_ERRORS, { code: "NOT_FOUND", status: 404 }],
			response: missionTimesResponse,
			summary: "Fastest teams on an MvM mission (top 25), and on each wave",
			tags: ["stats"],
		}),
		validate("query", missionTimesQuery),
		async (c) => {
			const { extended, invalid, x1000, ...wanted } = c.req.valid("query");
			const body = await missionTimesBoard(
				{
					...wanted,
					extended: onOff(extended),
					invalid: onOff(invalid),
					x1000: onOff(x1000),
				},
				withTeamTags
			);
			publicCache(c);
			return c.json(body);
		}
	);
