// A round of a tournament opens (#108): its task becomes a normal challenge
// set, so the game shows it and counts it like every other challenge, and the
// players in the round get their row of it. In the first round everyone who
// plays is entered. Every step only adds what is missing, so a run that stops
// half way or runs twice changes nothing.
import {
	ChallengeModel,
	ChallengeSetModel,
	mongoose,
	ProfileModel,
	TournamentModel,
	TournamentPlayerModel,
	UserChallengeModel,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import {
	type OnlinePlayer,
	playersOnline,
	type Write,
	writeRows,
} from "../challenges/auto-start";
import { eventCategoryId } from "../challenges/factory";
import { taskWords } from "../events/campaign";
import { skipsOf } from "../progression/seasons/rewards";
import type { ObjectId, RoundDoc, TournamentDoc } from "./common";

/** Whether round `i` can open now: its time came and the one before is counted. */
export function isDue(
	{ rounds, status }: Pick<TournamentDoc, "rounds" | "status">,
	i: number,
	now: Date
): boolean {
	const round = rounds[i];
	if (!(round && (status === "scheduled" || status === "running"))) {
		return false;
	}
	return (
		!round.openedAt &&
		round.startsAt <= now &&
		(i === 0 || !!rounds[i - 1]?.cutAt)
	);
}

/** Open round `i`. False when another run did. */
export async function openRound(
	{ _id, createdById }: TournamentDoc,
	i: number,
	now: Date
): Promise<boolean> {
	const [categoryId, author] = await Promise.all([
		eventCategoryId(),
		ProfileModel.findOne({ userId: createdById }, { steamId: 1 }).lean(),
	]);
	if (!categoryId) {
		throw new Error("The Events group of the challenges is missing");
	}
	return await withTransaction(async (session) => {
		const setId = new mongoose.Types.ObjectId();
		const challengeId = new mongoose.Types.ObjectId();
		// The stored round, not the one read before: staff may have saved
		// another date or task a moment ago.
		const doc = await TournamentModel.findOneAndUpdate(
			{
				_id,
				[`rounds.${i}.openedAt`]: null,
				[`rounds.${i}.startsAt`]: { $lte: now },
				status: { $in: ["scheduled", "running"] },
			},
			{
				$set: {
					[`rounds.${i}.challengeId`]: challengeId,
					[`rounds.${i}.challengeSetId`]: setId,
					[`rounds.${i}.openedAt`]: now,
					status: "running",
				},
			},
			{ returnDocument: "after", session }
		).lean<TournamentDoc>();
		const round = doc?.rounds[i];
		if (!(doc && round)) {
			return false;
		}
		const by = {
			authorId: createdById,
			authorSteamId: author?.steamId ?? "",
			publishedAt: now,
			unlockAt: round.startsAt,
		};
		await ChallengeSetModel.create(
			[
				{
					...by,
					_id: setId,
					categoryId,
					code: "",
					description: doc.description,
					enabled: true,
					expiresAt: round.endsAt,
					image: "",
					name: `${doc.name}: ${round.name}`,
					// Rewards are for the final places, not for the task.
					rewardRequirement: -1,
					tournamentId: _id,
				},
			],
			{ session }
		);
		const { built } = round;
		await ChallengeModel.create(
			[
				{
					...by,
					_id: challengeId,
					description: "",
					filter: built.filter,
					lawModuleId: built.lawModuleId,
					name: taskWords(built.data),
					points: built.goal,
					position: 0,
					setId,
					task: { ...built.data, goal: built.goal },
				},
			],
			{ session }
		);
		return true;
	});
}

/** Enter the players who are on a server now. Answers how many are new. */
async function enrol(
	tournamentId: ObjectId,
	online: readonly OnlinePlayer[],
	now: Date
): Promise<number> {
	const known = await TournamentPlayerModel.distinct("userId", {
		tournamentId,
		userId: { $in: online.map((p) => p.userId) },
	});
	const have = new Set(known.map(String));
	const missing = online.filter((p) => !have.has(String(p.userId)));
	if (missing.length === 0) {
		return 0;
	}
	const skips = await skipsOf(
		missing.map(({ steamId, userId }) => ({ rank: 0, steamId, userId })),
		now
	);
	const fresh = missing.filter((p) => !skips.has(String(p.userId)));
	if (fresh.length === 0) {
		return 0;
	}
	const { upsertedCount } = await TournamentPlayerModel.bulkWrite(
		fresh.map(({ steamId, userId }) => ({
			updateOne: {
				filter: { tournamentId, userId },
				update: {
					$setOnInsert: {
						enteredAt: now,
						round: 0,
						status: "playing" as const,
						steamId,
					},
				},
				upsert: true,
			},
		})),
		{ ordered: false }
	);
	return upsertedCount;
}

/** What a player of the round still needs: a row, or their row back. */
function rowsToWrite(
	round: { challengeId: ObjectId; challengeSetId: ObjectId },
	players: readonly { steamId: string; userId: ObjectId }[],
	statuses: ReadonlyMap<string, string>,
	now: Date
): Write[] {
	const { challengeId, challengeSetId: setId } = round;
	return players.flatMap(({ steamId, userId }): Write[] => {
		const status = statuses.get(String(userId));
		if (status === "disabled") {
			return [
				{
					updateOne: {
						filter: { challengeId, status: "disabled", userId },
						update: { $set: { status: "active" } },
					},
				},
			];
		}
		return status
			? []
			: [
					{
						updateOne: {
							filter: { challengeId, userId },
							update: {
								$setOnInsert: {
									completedAt: null,
									pinned: false,
									progress: 0,
									receivedAt: now,
									setId,
									status: "active",
									steamId,
								},
							},
							upsert: true,
						},
					},
				];
	});
}

const isOpened = (
	round: RoundDoc
): round is RoundDoc & { challengeId: ObjectId; challengeSetId: ObjectId } =>
	!!(round.challengeId && round.challengeSetId);

/**
 * While round `i` is open: give every player in it their task. The first
 * round enters whoever is on a server; the later ones are for the players who
 * went on, also while they are offline.
 */
export async function fillRound(
	tournament: TournamentDoc,
	i: number,
	now: Date,
	signal?: AbortSignal
): Promise<{ entered: number; rows: number }> {
	const round = tournament.rounds[i];
	if (!(round && isOpened(round)) || round.endsAt <= now) {
		return { entered: 0, rows: 0 };
	}
	let entered = 0;
	let who: object = {};
	if (i === 0) {
		const online = await playersOnline();
		if (online.length === 0) {
			return { entered: 0, rows: 0 };
		}
		entered = await enrol(tournament._id, online, now);
		who = { userId: { $in: online.map((p) => p.userId) } };
	}
	const players = await TournamentPlayerModel.find(
		{ ...who, round: i, status: "playing", tournamentId: tournament._id },
		{ steamId: 1, userId: 1 }
	).lean();
	const rows = await UserChallengeModel.find(
		{
			challengeId: round.challengeId,
			userId: { $in: players.map((p) => p.userId) },
		},
		{ status: 1, userId: 1 }
	).lean();
	const ops = rowsToWrite(
		round,
		players,
		new Map(rows.map((r) => [String(r.userId), r.status])),
		now
	);
	await writeRows(ops, signal);
	return { entered, rows: ops.length };
}
