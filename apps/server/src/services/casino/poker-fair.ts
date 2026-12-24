// The fair record of a poker hand (#848). The deck of a hand is shuffled before
// the deal, like at every table (./table-fair.ts), but it can never come out as
// a whole: that would show the folded hands. So each of the 52 cards is locked
// on its own, with its own salt, and the published hash covers the 52 locks. A
// lock is opened by its card and salt, and only for a card the reader may see.
// A salt says nothing about the others: they are made from the server seed,
// which stays secret for ever.
import { createHash, createHmac } from "node:crypto";
import { splitCards } from "@hype/contracts/blackjack-rules";
import type { PokerOpenCard } from "@hype/contracts/poker";

import { type FairRecord, newFairRecord } from "./table-fair";

const sha256 = (text: string) =>
	createHash("sha256").update(text).digest("hex");

/** What locks the card at `position` (1 to 52) of the deck. */
const saltOf = (serverSeed: string, position: number): string =>
	createHmac("sha256", serverSeed).update(`poker:${position}`).digest("hex");

/** The lock of one card. */
export const cardHash = (
	number: number,
	{ card, position, salt }: PokerOpenCard
): string => sha256(`${number}-${position}-${salt}-${card}`);

/** The hash that is published before the deal. */
export const deckHash = (
	publicSeed: string,
	number: number,
	locks: readonly string[]
): string => sha256(`${publicSeed}-${number}-${locks.join("-")}`);

export interface SecretDeck {
	number: number;
	/** The 52 cards, in the order they are dealt. */
	result: string;
	serverSeed: string;
}

/** The cards at `indexes` (0 first) with what opens them. */
export const openCards = (
	{ result, serverSeed }: SecretDeck,
	indexes: readonly number[]
): PokerOpenCard[] => {
	const deck = splitCards(result);
	return indexes.map((index) => ({
		card: deck[index] ?? "",
		position: index + 1,
		salt: saltOf(serverSeed, index + 1),
	}));
};

/** The 52 locks of a deck, in its order. */
export const locksOf = (deck: SecretDeck): string[] =>
	openCards(
		deck,
		splitCards(deck.result).map((_, index) => index)
	).map((card) => cardHash(deck.number, card));

/** Seeds and hash for the shuffled `deck` of hand `number`. */
export function newPokerRecord(number: number, deck: string): FairRecord {
	const record = newFairRecord(number, deck);
	return {
		...record,
		hash: deckHash(
			record.publicSeed,
			number,
			locksOf({ number, result: deck, serverSeed: record.serverSeed })
		),
	};
}

/* ------------------------------- the places ------------------------------- */

// Two rounds of one card each, the first left of the button first, then the
// board. No card is burned: that is for marked cards, and there are none.

/** Where the two cards of seat `index` of `players` are in the deck. */
export const holeAt = (index: number, players: number): number[] => [
	index,
	index + players,
];

/** Where the first `count` cards of the board are in the deck. */
export const boardAt = (count: number, players: number): number[] =>
	Array.from({ length: count }, (_, i) => 2 * players + i);
