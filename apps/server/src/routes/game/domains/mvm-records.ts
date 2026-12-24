// Game reads of the MvM records (#1913), mounted by ./presentation-gamemodes.ts
// at /mvm/records behind the server token. titan-mvm's !records menu asks for
// them; the star times are GET /mvm/star-times.
//
//   GET /mvm/records/missions?map&q                      the missions of a map, those a search finds, or the played ones
//   GET /mvm/records/board?mission&team&x1000&extended&steamId  the best runs and waves of a mission, and a player's own best
//   GET /mvm/records/runs/:id                            one run: its players and waves
//
// The first two never answer 404: a plugin that gets one there talks to a site
// from before these routes.
import type { PlayerRef } from "@hype/contracts/stats";
import {
	MvmRecordsBoardSchema,
	MvmRecordsListSchema,
	MvmRecordsRunSchema,
	ObjectIdString,
	SteamId64,
} from "@hype/game-contract";
import { Hono } from "hono";
import { z } from "zod";

import { validate } from "../../../lib/http";
import { describe } from "../../../lib/route-meta";
import {
	recordBoard,
	recordMissions,
	recordRun,
} from "../../../services/game/presentation-gamemodes/mvm-records";
import { onOff } from "../../stats/mission-schemas";
import { missionStarsQuery } from "../../stats/mission-star-schemas";
import { withNameTags } from "../../stats/shared";
import { type GameEnv, perServerLimit } from "../auth";

/** As the site's routes do it: both read the same cached boards and runs. */
const withTeamTags = (players: PlayerRef[]) =>
	withNameTags(players.map((player) => ({ player })));

const missionsQuery = z.object({
	map: z
		.string()
		.trim()
		.max(200)
		.optional()
		.describe("Only the missions of this map, those without runs too"),
	q: z
		.string()
		.trim()
		.max(100)
		.optional()
		.describe("Words in the mission's name, its popfile name or its map"),
});

const boardQuery = missionStarsQuery.extend({
	steamId: SteamId64.optional().describe("Whose own best is wanted"),
});

export const mvmRecordsGameRoutes = new Hono<GameEnv>()
	.get(
		"/missions",
		describe({
			errors: [{ code: "VALIDATION_ERROR", status: 400 }],
			response: MvmRecordsListSchema,
			summary: "The MvM missions of the in-game records menu",
			tags: ["game"],
		}),
		perServerLimit("game.mvm.records.missions", 120),
		validate("query", missionsQuery),
		async (c) => c.json(await recordMissions(c.req.valid("query")))
	)
	.get(
		"/board",
		describe({
			description:
				"What /api/stats/leaderboards/missions/board answers, cut to what a menu shows. A mission nobody knows has an empty board.",
			errors: [{ code: "VALIDATION_ERROR", status: 400 }],
			response: MvmRecordsBoardSchema,
			summary:
				"The best runs of an MvM mission, the best time of each wave and a player's own best",
			tags: ["game"],
		}),
		perServerLimit("game.mvm.records.board", 120),
		validate("query", boardQuery),
		async (c) => {
			const { extended, x1000, ...wanted } = c.req.valid("query");
			return c.json(
				await recordBoard(
					{ ...wanted, extended: onOff(extended), x1000: onOff(x1000) },
					withTeamTags
				)
			);
		}
	)
	.get(
		"/runs/:id",
		describe({
			errors: [
				{ code: "VALIDATION_ERROR", status: 400 },
				{ code: "NOT_FOUND", status: 404 },
			],
			response: MvmRecordsRunSchema,
			summary: "One finished MvM run: its players, its time and its waves",
			tags: ["game"],
		}),
		perServerLimit("game.mvm.records.run", 120),
		validate("param", z.object({ id: ObjectIdString })),
		async (c) => c.json(await recordRun(c.req.valid("param").id, withTeamTags))
	);
