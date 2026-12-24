// Challenge cards (#111): make one, take it back, and the objectives to pick
// from. A card has one objective of the LAW modules, from the same list player
// contracts use (no idle, economy or meta objectives). It gives nothing.
import { CARD_LIMITS as L } from "@hype/contracts/challenge-cards";
import {
	PLAYER_CONTRACT_GOALS,
	playerContractLawLabel,
} from "@hype/contracts/player-contracts";
import { findBlockedWord } from "@hype/contracts/text-blocklist";
import {
	type ChallengeCard,
	ChallengeCardModel,
	ChallengeUserStateModel,
	type mongoose,
} from "@hype/db";
import { outsideTransaction } from "@hype/db/lib/tx";

import { knownGamemodes } from "../player-contracts/catalog";
import { isTracked, lawOptions } from "../player-contracts/law";
import { authorDisplayName, plainContractText } from "../player-contracts/text";
import { cached } from "../stats/cache";
import { cardError } from "./errors";

export type Id = mongoose.Types.ObjectId;
export type CardRow = ChallengeCard & { _id: Id; createdAt: Date };

/** What a new card starts with in Top rated: five 3-star votes. */
const PRIOR_VOTES = 5;
const PRIOR_STARS = 3;
const DAY_MS = 86_400_000;
const NOT_A_WORD = /[^\p{L}\p{N}]+/u;

/** Sort key of Top rated (packages/db challenge-cards `ratingScore`). */
export const ratingScore = (sum: number, count: number): number =>
	(sum + PRIOR_STARS * PRIOR_VOTES) / (count + PRIOR_VOTES);

/** Lowercase words of a text, each once. */
export const searchWords = (text: string): string[] => [
	...new Set(text.toLowerCase().split(NOT_A_WORD).filter(Boolean)),
];

export interface CardObjective {
	code: string;
	label: string;
	max: number;
	min: number;
}

/**
 * The objectives a card can have now: the LAW modules that exist and that a
 * server in the list can count, by name, with the range of the goal.
 */
export const cardObjectives = (): Promise<CardObjective[]> =>
	cached("challenge-cards:objectives", 60_000, () =>
		outsideTransaction(async () => {
			const [options, gamemodes] = await Promise.all([
				lawOptions(),
				knownGamemodes(),
			]);
			return options
				.filter((option) => isTracked(option.code, gamemodes))
				.map((option) => {
					const { max, min } = PLAYER_CONTRACT_GOALS[option.class];
					return { code: option.code, label: option.label, max, min };
				})
				.sort((a, b) => a.label.localeCompare(b.label));
		})
	);

/** One player's card writes run one after the other, so no limit is passed twice. */
export async function fenceCards(
	userId: Id,
	session: mongoose.ClientSession
): Promise<void> {
	await ChallengeUserStateModel.updateOne(
		{ userId },
		{ $inc: { version: 1 }, $setOnInsert: { userId } },
		{ session, upsert: true }
	);
}

/** The name as it is stored; throws when it is too short, too long or blocked. */
export function cardName(input: string): string {
	const name = plainContractText(input);
	if (name.length < L.nameMin || name.length > L.nameMax) {
		throw cardError("nameLength");
	}
	if (findBlockedWord(name)) {
		throw cardError("nameBlocked");
	}
	return name;
}

export async function createCard(
	author: { name: string; steamId: string; userId: Id },
	input: { code: string; goal: number; name: string },
	session: mongoose.ClientSession,
	now = new Date()
): Promise<{ cardId: string; name: string }> {
	const name = cardName(input.name);
	const objective = (await cardObjectives()).find((o) => o.code === input.code);
	if (!objective) {
		throw cardError("objective");
	}
	if (input.goal < objective.min || input.goal > objective.max) {
		throw cardError("goal");
	}
	await fenceCards(author.userId, session);
	const open = await ChallengeCardModel.countDocuments(
		{ authorId: author.userId, status: "open" },
		{ session }
	);
	if (open >= L.open) {
		throw cardError("limit");
	}
	const today = await ChallengeCardModel.countDocuments(
		{
			authorId: author.userId,
			createdAt: { $gt: new Date(now.getTime() - DAY_MS) },
		},
		{ session }
	);
	if (today >= L.createdPerDay) {
		throw cardError("dailyLimit");
	}
	const [card] = await ChallengeCardModel.create(
		[
			{
				authorId: author.userId,
				authorName: authorDisplayName(author.name),
				authorSteamId: author.steamId,
				code: objective.code,
				goal: input.goal,
				name,
				ratingScore: ratingScore(0, 0),
				search: searchWords(
					`${name} ${playerContractLawLabel(objective.code)}`
				),
			},
		],
		{ session }
	);
	return { cardId: String(card?._id), name };
}

/** The maker takes a card back: out of the browser, players on it may finish. */
export async function deleteCard(
	userId: Id,
	cardId: string,
	session: mongoose.ClientSession
): Promise<void> {
	const done = await ChallengeCardModel.updateOne(
		{ _id: cardId, authorId: userId, status: "open" },
		{ $set: { status: "deleted" } },
		{ session }
	);
	if (done.modifiedCount === 0) {
		throw cardError("notFound");
	}
}
