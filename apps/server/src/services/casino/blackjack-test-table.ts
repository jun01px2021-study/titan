// Players at the Scrap table with chosen cards (#848), for the tests of
// blackjack that need the database.
import { expect } from "bun:test";

import type { BlackjackMove } from "@hype/contracts/blackjack";
import { CasinoTableRoundModel, LedgerEntryModel } from "@hype/db";

import { currentRound, makeMove, placeBet, playDueRounds } from "./blackjack";
import { stackDeck } from "./blackjack-test-deck";
import { makeUser, profileOf, type TestUser } from "./test-helpers";

export const OPEN = { status: "open", table: "scrap" } as const;

export const coinsOf = async (user: TestUser) =>
	(await profileOf(user.id))?.luckycoins;

/** Ledger rows of a player: reason and coins, oldest first. */
export const ledgerOf = async (user: TestUser) =>
	(
		await LedgerEntryModel.find({ userId: user.userId }).sort({ _id: 1 }).lean()
	).map((row) => [row.reason, row.delta]);

export const openRow = async () => {
	const round = await CasinoTableRoundModel.findOne(OPEN).lean();
	if (!round) {
		throw new Error("No open round");
	}
	return { ...round, step: round.step ?? 0 };
};

/** Bet at the Scrap table, in its open round. */
export async function betOn(user: TestUser, coins: number) {
	const { number } = await currentRound("scrap");
	await placeBet(user.id, { coins, round: number, table: "scrap" });
	return number;
}

/** The cards of the open round, set for the test. */
export const fixDeck = (cards: Parameters<typeof stackDeck>[0]) =>
	CasinoTableRoundModel.updateOne(OPEN, { $set: { result: stackDeck(cards) } });

/** The time of the bets, of the question or of the turn is over now. */
export const endTime = () =>
	CasinoTableRoundModel.updateOne(OPEN, {
		$set: { closesAt: new Date(Date.now() - 1000) },
	});

export const later = () => new Date(Date.now() + 60_000);

/** Betting is over: the cards are dealt, and the turn starts now. */
export async function dealNow() {
	await endTime();
	expect((await playDueRounds()).moved).toBe(1);
}

/** A move on the round as it stands, like the page sends it. */
export async function moveNow(user: TestUser, move: BlackjackMove) {
	const { number, step } = await openRow();
	await makeMove(user.id, { move, round: number, step, table: "scrap" });
}

/** One player with 100 coins, `coins` bet, and these cards dealt. */
export async function seated(
	coins: number,
	cards: Parameters<typeof stackDeck>[0]
) {
	const user = await makeUser({ luckycoins: 100 });
	const number = await betOn(user, coins);
	await fixDeck(cards);
	await dealNow();
	return { number, user };
}
