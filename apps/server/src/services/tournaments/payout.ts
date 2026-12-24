// The end of a tournament (#108): every place with a reward gets it once, and
// the final placements go out as one post and one chat line. One player is
// one transaction, so a run that stops goes on where it was.
import {
	NotificationModel,
	PostModel,
	TournamentModel,
	TournamentPlayerModel,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { notify } from "../core/notifications";
import {
	grantResolved,
	resolveRewards,
} from "../game/challenges-contracts/rewards";
import { siteCtxIn } from "../game/core/site-ctx";
import { skipsOf } from "../progression/seasons/rewards";
import { publishSystemPost } from "../social/system-posts";
import { authorOf, loadAuthors } from "../workshop/common";
import {
	type PlayerDoc,
	type RewardTierDoc,
	type TournamentDoc,
	tournamentHref,
} from "./common";

export interface PayoutResult {
	/** Every place was handled and the result was posted. */
	done: boolean;
	/** Rewards given in this run. */
	paid: number;
}

const tierOf = (
	tiers: readonly RewardTierDoc[],
	place: number
): RewardTierDoc | undefined =>
	tiers.find((tier) => tier.fromPlace <= place && place <= tier.toPlace);

/** Give one player the rewards of their place. False when that was done. */
const payPlayer = (
	{ _id, name }: TournamentDoc,
	{ _id: playerId, place, userId }: PlayerDoc,
	items: RewardTierDoc["items"],
	now: Date
): Promise<boolean> =>
	withTransaction(async (session) => {
		const claimed = await TournamentPlayerModel.updateOne(
			{ _id: playerId, paidAt: null, skip: null },
			{ $set: { paidAt: now } },
			{ session }
		);
		if (claimed.modifiedCount === 0) {
			return false;
		}
		const ctx = await siteCtxIn(
			{
				ledgerRef: { id: playerId, type: "TournamentPlayer" },
				type: "site.tournament.reward",
				userId,
			},
			session
		);
		if (!ctx) {
			throw new Error(`no profile for the player ${String(playerId)}`);
		}
		const { granted } = await grantResolved(
			ctx,
			userId,
			await resolveRewards(items, session),
			{
				earned: {
					id: String(_id),
					kind: "tournament",
					name,
					numbers: [place ?? 0],
				},
				reason: "tournament.reward",
				xpReason: "contract",
			}
		);
		await notify(
			{
				category: "activity",
				href: tournamentHref(_id),
				message: granted.map((reward) => reward.label).join(", "),
				payload: { place, tournamentId: String(_id) },
				recipientId: userId,
				title: `Your reward for place #${place} in ${name}`,
				type: "tournament.reward",
			},
			session
		);
		return true;
	});

/** Close the tournament and post the best three, once. */
const announce = ({ _id, name }: TournamentDoc, now: Date): Promise<boolean> =>
	withTransaction(async (session) => {
		const closed = await TournamentModel.updateOne(
			{ _id, rewardsPaidAt: null, status: "ended" },
			{ $set: { rewardsPaidAt: now } },
			{ session }
		);
		if (closed.modifiedCount === 0) {
			return false;
		}
		const best = await TournamentPlayerModel.find(
			{ place: { $gte: 1 }, tournamentId: _id },
			{ place: 1, steamId: 1, userId: 1 },
			{ session }
		)
			.sort({ place: 1 })
			.limit(3)
			.lean();
		const refId = String(_id);
		const posted = await PostModel.exists({
			kind: "tournament_top",
			refId,
		}).session(session);
		if (best.length === 0 || posted) {
			return true;
		}
		const names = await loadAuthors(best.map((player) => player.userId));
		await publishSystemPost(
			"tournament_top",
			{
				name,
				top: best.map((player) => ({
					name: authorOf(names, player.userId).name,
					rank: player.place ?? 0,
					steamId: player.steamId,
				})),
				tournamentId: refId,
			},
			{ refId, refType: "Tournament", session }
		);
		return true;
	});

/** Pay every place that has a reward, then announce the result. */
export async function payTournament(
	tournament: TournamentDoc,
	now: Date,
	signal?: AbortSignal
): Promise<PayoutResult> {
	const { _id, rewards } = tournament;
	const open = await TournamentPlayerModel.find({
		paidAt: null,
		place: { $gte: 1, $lte: rewards.at(-1)?.toPlace ?? 0 },
		skip: null,
		tournamentId: _id,
	})
		.sort({ place: 1 })
		.lean<PlayerDoc[]>();
	const due = open.flatMap((player) => {
		const tier = tierOf(rewards, player.place ?? 0);
		return tier ? [{ items: tier.items, player }] : [];
	});
	const skips = await skipsOf(
		due.map(({ player: { place, steamId, userId } }) => ({
			rank: place ?? 0,
			steamId,
			userId,
		})),
		now
	);
	const failures: unknown[] = [];
	let paid = 0;
	for (const { items, player } of due) {
		if (signal?.aborted) {
			return { done: false, paid };
		}
		const skip = skips.get(String(player.userId));
		try {
			if (skip) {
				// The place stays theirs; nobody moves up after the end.
				// biome-ignore lint/performance/noAwaitInLoops: one player at a time
				await TournamentPlayerModel.updateOne(
					{ _id: player._id, paidAt: null },
					{ $set: { skip } }
				);
			} else if (await payPlayer(tournament, player, items, now)) {
				paid += 1;
			}
		} catch (error) {
			// The others still get theirs; the next run tries this one again.
			failures.push(error);
		}
	}
	if (failures.length > 0) {
		throw new AggregateError(
			failures,
			`${failures.length} tournament rewards could not be given`
		);
	}
	return { done: await announce(tournament, now), paid };
}

/** Players told per transaction. */
const CHUNK = 200;

/** A cancelled tournament: tell the players who were still in it. */
export async function releasePlayers(
	{ _id, name }: Pick<TournamentDoc, "_id" | "name">,
	signal?: AbortSignal
): Promise<number> {
	let told = 0;
	while (!signal?.aborted) {
		// biome-ignore lint/performance/noAwaitInLoops: bounded transactions, in order
		const count = await withTransaction(async (session) => {
			const players = await TournamentPlayerModel.find(
				{ status: "playing", tournamentId: _id },
				{ userId: 1 },
				{ limit: CHUNK, session }
			).lean();
			if (players.length === 0) {
				return 0;
			}
			await TournamentPlayerModel.updateMany(
				{ _id: { $in: players.map((player) => player._id) } },
				{ $set: { status: "out" } },
				{ session }
			);
			await NotificationModel.insertMany(
				players.map(({ userId }) => ({
					category: "activity" as const,
					message: "Staff stopped it before the end, so there is no winner.",
					payload: { href: "/tournament", tournamentId: String(_id) },
					recipientId: userId,
					title: `${name} was cancelled`,
					type: "tournament.cancelled",
				})),
				{ session }
			);
			return players.length;
		});
		if (count === 0) {
			break;
		}
		told += count;
	}
	return told;
}
