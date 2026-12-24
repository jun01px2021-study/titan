// The end of Black vs White (#380): the result, and the limited-time campaign
// contract of the winning side.
import {
	TUG_ACTIVE_XP,
	TUG_SIDE_NAMES,
} from "@hype/contracts/tug-of-war-rules";
import {
	ChallengeModel,
	ChallengeSetModel,
	NotificationModel,
	type TugEvent,
	TugEventModel,
	type TugPlayer,
	TugPlayerModel,
	UserChallengeModel,
} from "@hype/db";
import { isDuplicateKeyError } from "@hype/db/lib/errors";
import { withTransaction } from "@hype/db/lib/tx";
import type { Types } from "mongoose";

import { queueInGameBroadcast } from "../casino/common";
import { endLine } from "./chat";
import { resultOf, rewardedSides } from "./score";

const DAY_MS = 86_400_000;
const BATCH = 100;
export const TUG_REWARD_TYPE = "event.tug_reward";

/**
 * Ends the event with the score it has. The contract opens for the winners in
 * the same transaction. False when it is no longer live, or more XP was added.
 */
export async function finishTug(event: TugEvent, now: Date): Promise<boolean> {
	const winner = resultOf(event);
	return await withTransaction(async (session) => {
		const ended = await TugEventModel.updateOne(
			{ _id: event._id, foldedTo: event.foldedTo, status: "live" },
			{
				$set: {
					endedAt: event.foldedTo,
					rewardsPaidAt: winner ? null : now,
					status: "ended",
					winner,
				},
			},
			{ session }
		);
		if (ended.modifiedCount === 0) {
			return false;
		}
		if (winner) {
			await ChallengeSetModel.updateOne(
				{ _id: event.rewardSetId },
				{
					$set: {
						enabled: true,
						expiresAt: new Date(now.getTime() + event.rewardDays * DAY_MS),
						unlockAt: now,
					},
				},
				{ session }
			);
		}
		await queueInGameBroadcast({ chat: endLine(event.name, winner) }, session);
		return true;
	});
}

/** Everyone on a winning side who earned enough XP to count. */
export const winnersOf = (event: Pick<TugEvent, "_id" | "winner">) => ({
	eventId: event._id,
	side: { $in: rewardedSides(event.winner) },
	xp: { $gte: TUG_ACTIVE_XP },
});

/** Puts the contracts on the players' lists; one they have stays as it is. */
async function giveContracts(
	setId: Types.ObjectId,
	challengeIds: Types.ObjectId[],
	players: Pick<TugPlayer, "steamId" | "userId">[],
	now: Date
): Promise<void> {
	const ops = players.flatMap(({ steamId, userId }) =>
		challengeIds.map((challengeId) => ({
			updateOne: {
				filter: { challengeId, userId },
				update: {
					$setOnInsert: {
						completedAt: null,
						pinned: false,
						progress: 0,
						receivedAt: now,
						setId,
						status: "active" as const,
						steamId,
					},
				},
				upsert: true,
			},
		}))
	);
	try {
		await UserChallengeModel.bulkWrite(ops, { ordered: false });
	} catch (error) {
		// Another run put the same rows there at the same moment.
		if (!isDuplicateKeyError(error)) {
			throw error;
		}
	}
}

/** Marks the players as rewarded and tells them, once. */
async function tellWinners(
	event: TugEvent,
	players: Pick<TugPlayer, "_id" | "userId">[],
	now: Date
): Promise<number> {
	const what =
		event.winner === "draw"
			? "It ended in a draw, so both sides win."
			: `${TUG_SIDE_NAMES[event.winner === "black" ? "black" : "white"]} won.`;
	return await withTransaction(async (session) => {
		const open = await TugPlayerModel.find(
			{ _id: { $in: players.map((p) => p._id) }, rewardedAt: null },
			{ userId: 1 },
			{ session }
		).lean();
		if (open.length === 0) {
			return 0;
		}
		await TugPlayerModel.updateMany(
			{ _id: { $in: open.map((p) => p._id) } },
			{ $set: { rewardedAt: now } },
			{ session }
		);
		await NotificationModel.insertMany(
			open.map((player) => ({
				category: "activity",
				message: `${what} You have ${event.rewardDays} ${event.rewardDays === 1 ? "day" : "days"} to finish your reward contract.`,
				payload: {
					href: `/contracts/campaign?set=${event.rewardSetId}`,
					tugEventId: String(event._id),
				},
				recipientId: player.userId,
				title: `${event.name}: your reward contract is here`,
				type: TUG_REWARD_TYPE,
			})),
			{ session }
		);
		return open.length;
	});
}

/**
 * Gives every winner the contract, a batch at a time. It can stop anywhere and
 * go on in the next run. Returns how many players got it now.
 */
export async function payTug(
	event: TugEvent,
	now: Date,
	signal?: AbortSignal
): Promise<number> {
	const contracts = await ChallengeModel.find(
		{ setId: event.rewardSetId },
		{ _id: 1 }
	).lean();
	if (contracts.length === 0) {
		// Staff see it on their page; the winners get it once a contract is there.
		return 0;
	}
	const contractIds = contracts.map((c) => c._id);
	let rewarded = 0;
	while (!signal?.aborted) {
		// biome-ignore lint/performance/noAwaitInLoops: one batch after the other
		const players = await TugPlayerModel.find(
			{ ...winnersOf(event), rewardedAt: null },
			{ steamId: 1, userId: 1 }
		)
			.limit(BATCH)
			.lean();
		if (players.length === 0) {
			await TugEventModel.updateOne(
				{ _id: event._id, rewardsPaidAt: null },
				{ $set: { rewardsPaidAt: now } }
			);
			break;
		}
		await giveContracts(event.rewardSetId, contractIds, players, now);
		rewarded += await tellWinners(event, players, now);
	}
	return rewarded;
}
