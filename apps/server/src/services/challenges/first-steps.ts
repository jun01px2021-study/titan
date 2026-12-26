// The contract for new players (titantf/titan#2089): a set marked
// `newPlayersOnly` starts by itself with the first join of a Steam account,
// together with the welcome boost (../welcome-boost/give.ts, #1716), which
// decides who is new. Staff write it like any other campaign contract; the first
// one is ./first-steps-pack.ts. Nobody else is offered it.
import {
	ChallengeCategoryModel,
	ChallengeModel,
	ChallengeRequirementModel,
	ChallengeSetModel,
	type mongoose,
	UserChallengeModel,
	WelcomeBoostModel,
} from "@hype/db";

import { STEP_IN_PLAY } from "../game/challenges-contracts/game-fit";
import { startsOnItsOwn } from "./rules";

interface Player {
	steamId: string;
	userId: mongoose.Types.ObjectId;
}

/** The sets that start for a new player at `at`, oldest first. */
async function setsForNewPlayers(at: Date, session: mongoose.ClientSession) {
	const sets = await ChallengeSetModel.find(
		{ enabled: true, newPlayersOnly: true, unlockAt: { $lte: at } },
		{
			categoryId: 1,
			code: 1,
			enabled: 1,
			eventId: 1,
			expiresAt: 1,
			freeAt: 1,
			gemPrice: 1,
			name: 1,
			tournamentId: 1,
			unlockAt: 1,
		},
		{ session }
	)
		.sort({ _id: 1 })
		.lean();
	const live = sets.filter((set) => startsOnItsOwn(set, at));
	if (live.length === 0) {
		return [];
	}
	const [open, gated] = await Promise.all([
		ChallengeCategoryModel.distinct("_id", {
			_id: { $in: live.map((set) => set.categoryId) },
			enabled: true,
		}).session(session),
		// One with a set to finish first waits for the auto-start job.
		ChallengeRequirementModel.distinct("setId", {
			setId: { $in: live.map((set) => set._id) },
		}).session(session),
	]);
	const openIds = new Set(open.map(String));
	const gatedIds = new Set(gated.map(String));
	return live.filter(
		(set) =>
			openIds.has(String(set.categoryId)) && !gatedIds.has(String(set._id))
	);
}

/**
 * Gives a player who joins for the first time their First steps, in the
 * transaction of the join: the challenge rows are unique per player, so a
 * join that runs again adds nothing. Returns the names of the sets.
 */
export async function startFirstSteps(
	player: Player,
	at: Date,
	session: mongoose.ClientSession
): Promise<string[]> {
	const sets = await setsForNewPlayers(at, session);
	if (sets.length === 0) {
		return [];
	}
	const steps = await ChallengeModel.find(
		{ ...STEP_IN_PLAY, setId: { $in: sets.map((set) => set._id) } },
		{ setId: 1 },
		{ session }
	).lean();
	if (steps.length === 0) {
		return [];
	}
	await UserChallengeModel.bulkWrite(
		steps.map((step) => ({
			updateOne: {
				filter: { challengeId: step._id, userId: player.userId },
				update: {
					$setOnInsert: {
						completedAt: null,
						pinned: false,
						progress: 0,
						receivedAt: at,
						setId: step.setId,
						status: "active" as const,
						steamId: player.steamId,
					},
				},
				upsert: true,
			},
		})),
		{ session }
	);
	const started = new Set(steps.map((step) => String(step.setId)));
	return sets
		.filter((set) => started.has(String(set._id)))
		.map((set) => set.name);
}

/**
 * Who of `players` is still in their first days (their welcome boost as a new
 * player runs), by user id. The boost is kept per Steam account and names the
 * account it was given to: a second account of the same player is not new.
 */
export async function newPlayersAmong(
	players: readonly Player[],
	now: Date
): Promise<Set<string>> {
	const boosts = await WelcomeBoostModel.find(
		{
			endsAt: { $gt: now },
			kind: "new",
			steamId: { $in: players.map((player) => player.steamId) },
		},
		{ userId: 1 }
	).lean();
	return new Set(boosts.map((boost) => String(boost.userId)));
}
