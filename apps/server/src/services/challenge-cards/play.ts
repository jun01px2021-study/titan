// Playing and rating challenge cards (#111): start, stop, complete, rate.
import { CARD_LIMITS as L } from "@hype/contracts/challenge-cards";
import {
	ChallengeCardModel,
	ChallengeCardRatingModel,
	type ChallengeCardRun,
	ChallengeCardRunModel,
	type mongoose,
} from "@hype/db";

import { type CardRow, fenceCards, type Id, ratingScore } from "./cards";
import { cardError } from "./errors";

export type RunRow = ChallengeCardRun & { _id: Id };

export interface PlayedCard {
	card: CardRow;
	run: RunRow;
}

/**
 * The cards the player plays now, in a fixed order: the section of the game
 * and the counter handler must agree on the index of each. A card staff
 * removed is not among them, even before its runs are stopped.
 */
export async function playedCards(
	userId: Id,
	session?: mongoose.ClientSession
): Promise<PlayedCard[]> {
	const options = session ? { session } : {};
	const runs = await ChallengeCardRunModel.find(
		{ status: "active", userId },
		null,
		options
	)
		.sort({ startedAt: 1, _id: 1 })
		.lean<RunRow[]>();
	if (runs.length === 0) {
		return [];
	}
	const cards = await ChallengeCardModel.find(
		{ _id: { $in: runs.map((r) => r.cardId) }, status: { $ne: "removed" } },
		null,
		options
	).lean<CardRow[]>();
	const byId = new Map(cards.map((card) => [String(card._id), card]));
	return runs
		.flatMap((run) => {
			const card = byId.get(String(run.cardId));
			return card ? [{ card, run }] : [];
		})
		.slice(0, L.active);
}

const cardOf = (cardId: string, session: mongoose.ClientSession) =>
	ChallengeCardModel.findOne(
		{ _id: cardId, status: { $ne: "removed" } },
		null,
		{ session }
	).lean<CardRow | null>();

const runOf = (userId: Id, cardId: string, session: mongoose.ClientSession) =>
	ChallengeCardRunModel.findOne({ cardId, userId }, null, {
		session,
	}).lean<RunRow | null>();

/** Play a card, or go on with one that was stopped. */
export async function startCard(
	userId: Id,
	cardId: string,
	session: mongoose.ClientSession,
	now = new Date()
): Promise<CardRow> {
	await fenceCards(userId, session);
	const card = await cardOf(cardId, session);
	const run = await runOf(userId, cardId, session);
	// A card its maker deleted is only there for players who began it.
	if (!card || (card.status !== "open" && !run)) {
		throw cardError("notFound");
	}
	if (run?.status === "active") {
		return card;
	}
	if (run?.status === "completed") {
		throw cardError("completed");
	}
	if ((await playedCards(userId, session)).length >= L.active) {
		throw cardError("activeLimit");
	}
	if (run) {
		await ChallengeCardRunModel.updateOne(
			{ _id: run._id },
			{ $set: { status: "active" } },
			{ session }
		);
		return card;
	}
	await ChallengeCardRunModel.create(
		[{ cardId: card._id, startedAt: now, status: "active", userId }],
		{ session }
	);
	await ChallengeCardModel.updateOne(
		{ _id: card._id },
		{ $inc: { plays: 1 } },
		{ session }
	);
	return card;
}

/** Stop playing a card; the progress stays for the next start. */
export async function stopCard(
	userId: Id,
	cardId: string,
	session: mongoose.ClientSession
): Promise<void> {
	const done = await ChallengeCardRunModel.updateOne(
		{ cardId, status: "active", userId },
		{ $set: { status: "stopped" } },
		{ session }
	);
	if (done.modifiedCount === 0) {
		throw cardError("notFound");
	}
}

/** The goal is reached. False when the run was not active any more. */
export async function completeCard(
	{ card, run }: PlayedCard,
	session: mongoose.ClientSession,
	now = new Date()
): Promise<boolean> {
	const done = await ChallengeCardRunModel.updateOne(
		{ _id: run._id, status: "active" },
		{ $set: { completedAt: now, progress: card.goal, status: "completed" } },
		{ session }
	);
	if (done.modifiedCount === 0) {
		return false;
	}
	await ChallengeCardModel.updateOne(
		{ _id: card._id },
		{ $inc: { completions: 1 } },
		{ session }
	);
	return true;
}

/** One rating per account: a new one takes the place of the old. */
export async function rateCard(
	userId: Id,
	{ cardId, stars }: { cardId: string; stars: number },
	session: mongoose.ClientSession
): Promise<void> {
	const card = await cardOf(cardId, session);
	if (!card) {
		throw cardError("notFound");
	}
	if (String(card.authorId) === String(userId)) {
		throw cardError("own");
	}
	const run = await runOf(userId, cardId, session);
	if (!run || run.progress <= 0) {
		throw cardError("notPlayed");
	}
	const old = await ChallengeCardRatingModel.findOneAndUpdate(
		{ cardId, userId },
		{ $set: { stars } },
		{ returnDocument: "before", session, upsert: true }
	).lean();
	const ratingSum = card.ratingSum + stars - (old?.stars ?? 0);
	const ratingCount = card.ratingCount + (old ? 0 : 1);
	// Another rating since this transaction read the card is a write conflict:
	// the transaction runs again with the new numbers.
	await ChallengeCardModel.updateOne(
		{ _id: card._id },
		{
			$set: {
				ratingCount,
				ratingScore: ratingScore(ratingSum, ratingCount),
				ratingSum,
			},
		},
		{ session }
	);
}
