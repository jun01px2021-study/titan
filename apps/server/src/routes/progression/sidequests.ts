// Work package: progression — side quests running on the game servers
// (titantf/titan#865, #670). Public: the contracts page shows them so a
// player can join the server and help. The game reports each run through
// `sidequests.start` / `sidequests.complete` (services/game/quests-law).
import {
	type RunningSideQuest,
	type RunningSideQuests,
	runningSideQuestsSchema,
} from "@hype/contracts/sidequests";
import { GameServerModel, GameSideQuestRunModel } from "@hype/db";
import { TEAM_CONTRACT_GOAL } from "@hype/game-contract";
import { Hono } from "hono";

import { type AppEnv, cacheFor } from "../../lib/http";
import { describe } from "../../lib/route-meta";
import { connectTarget, staffPlace } from "../../services/servers/format";
import { liveHostnames } from "../../services/servers/live-names";

const TAGS = ["progression"];
/** One quest per server at a time; this caps a broken feed. */
const MAX_RUNNING = 50;

interface RunRow {
	endsAt: Date;
	goal?: string | null;
	kind: RunningSideQuest["kind"];
	serverId: unknown;
	startedAt: Date;
	team: RunningSideQuest["team"];
}

interface ServerRow {
	_id: unknown;
	address: string;
	alias?: string | null;
	enabled?: boolean;
	region?: string | null;
}

/** Side quests not ended yet, soonest to end first, on listed servers. */
export async function runningSideQuests(now: Date): Promise<RunningSideQuests> {
	const runs = await GameSideQuestRunModel.find(
		// This list has no place for a contract with law objectives (#1251).
		{
			completedAt: null,
			endsAt: { $gt: now },
			kind: { $ne: TEAM_CONTRACT_GOAL },
		},
		{ endsAt: 1, goal: 1, kind: 1, serverId: 1, startedAt: 1, team: 1 }
	)
		.sort({ endsAt: 1 })
		.limit(MAX_RUNNING)
		.lean<RunRow[]>();
	if (runs.length === 0) {
		return { now: now.toISOString(), quests: [] };
	}
	const [servers, hostnames] = await Promise.all([
		GameServerModel.find(
			{ _id: { $in: runs.map((r) => r.serverId) } },
			{ address: 1, alias: 1, enabled: 1, region: 1 }
		).lean<ServerRow[]>(),
		liveHostnames(),
	]);
	const byId = new Map(servers.map((s) => [String(s._id), s]));
	const quests: RunningSideQuest[] = [];
	for (const run of runs) {
		const server = byId.get(String(run.serverId));
		if (!server || server.enabled === false) {
			continue;
		}
		const place = staffPlace(server, hostnames.get(String(server._id)));
		quests.push({
			connect: connectTarget(server),
			endsAt: run.endsAt.toISOString(),
			goal: run.goal ?? "",
			kind: run.kind,
			server: place.name,
			startedAt: run.startedAt.toISOString(),
			team: run.team,
		});
	}
	return { now: now.toISOString(), quests };
}

export const sidequestsRoutes = new Hono<AppEnv>().get(
	"/",
	describe({
		response: runningSideQuestsSchema,
		summary: "Side quests running on the game servers right now",
		tags: TAGS,
	}),
	async (c) => {
		const body = await runningSideQuests(new Date());
		cacheFor(c, 15, { staleWhileRevalidate: 30 });
		return c.json(body);
	}
);
