// Win runs (#213): MvM missions. A mission finished by the rules is a win for
// the players its rating would pay (ranked, in enough waves, not away). A
// mission with too many lost waves is one loss, and no win any more when the
// team gets through it after all: a run has one result per mission.
import { WIN_RUN } from "@hype/contracts/win-run";
import { NovusSessionModel, NovusWaveModel } from "@hype/db";

import type { EventCtx } from "../core/registry";
import type { ObjectId } from "../core/types";
import { NOT_AFK } from "../presentation-gamemodes/mvm-times";
import { type RunResult, runsCount, settleGame } from "./settle";

interface Mission {
	map: string;
	sessionId: ObjectId;
}

async function settleMission(
	ctx: EventCtx,
	{ map, sessionId }: Mission,
	results: readonly RunResult[]
): Promise<RunResult[]> {
	const session = await NovusSessionModel.findById(
		sessionId,
		{ playedAt: 1 },
		{ session: ctx.session }
	).lean<{ playedAt?: Date | null }>();
	return session?.playedAt
		? await settleGame(
				ctx,
				{
					key: `mission:${String(sessionId)}`,
					kind: "mission",
					map,
					startedAt: session.playedAt,
				},
				results
			)
		: [];
}

/** The mission is done. `due`: the players its rating pays. */
export async function settleMissionWon(
	ctx: EventCtx,
	mission: Mission & {
		due: readonly { steamId: string }[];
		/** Players who were not away. */
		present: number;
		seconds: number;
	}
): Promise<RunResult[]> {
	const { minPlayers, minSeconds } = WIN_RUN.mission;
	if (
		!runsCount(ctx) ||
		mission.due.length === 0 ||
		mission.present < minPlayers ||
		mission.seconds < minSeconds
	) {
		return [];
	}
	return await settleMission(
		ctx,
		mission,
		mission.due.map(({ steamId }) => ({ steamId, won: true }))
	);
}

/** A ranked wave was lost. Call it after its rows are written. */
export async function settleLostWave(
	ctx: EventCtx,
	mission: Mission & {
		/** Players who were not away. */
		present: readonly string[];
	}
): Promise<RunResult[]> {
	const { lostWaves, minPlayers } = WIN_RUN.mission;
	if (!runsCount(ctx) || mission.present.length < minPlayers) {
		return [];
	}
	const lost = await NovusWaveModel.aggregate<{ _id: string; waves: number }>([
		{
			$match: {
				...NOT_AFK,
				sessionId: mission.sessionId,
				steamId: { $in: [...mission.present] },
				success: false,
				unranked: "",
			},
		},
		{ $group: { _id: "$steamId", waves: { $sum: 1 } } },
	]).session(ctx.session);
	return await settleMission(
		ctx,
		mission,
		lost
			.filter(({ waves }) => waves >= lostWaves)
			.map(({ _id }) => ({ steamId: _id, won: false }))
	);
}
