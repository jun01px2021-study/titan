// How the bots of the practice table play (#848). A bot knows its own two cards
// and the board, never the cards of others: it plays the hand out a few dozen
// times with random cards and weighs its chance against the price of a call.
import { type Rng, shuffled } from "@hype/contracts/daily-games/rng";
import { compareRanks, rankHand } from "@hype/contracts/poker-ranks";
import {
	optionsOf,
	type PokerHand,
	type PokerPlay,
} from "@hype/contracts/poker-rules";

import { DECK, knownTo, type Practice, playPractice } from "./practice";

/** Few on purpose: a bot is a little unsure, as a person is. */
const TRIES = 60;
const BOARD = 5;

/** What each chair adds to its chance: below 0 is careful, above it bold. */
const NERVE = [0, 0.06, -0.05, 0.02, 0.1, -0.02];

const BLUFFS = 0.07;
const RAISES = 0.65;
/** With a chance above this a bot puts in everything it has. */
const ALL_IN = 0.75;
/** A call for the whole stack needs this much more than a cheap one. */
const FEAR = 0.2;

interface Known {
	board: readonly string[];
	cards: readonly string[];
}

/** The chance, 0 to 1, to win against `others` hands nobody has seen. */
export function winChance(
	{ board, cards }: Known,
	others: number,
	rng: Rng
): number {
	const rest = DECK.filter(
		(card) => !(board.includes(card) || cards.includes(card))
	);
	const missing = BOARD - board.length;
	let won = 0;
	for (let i = 0; i < TRIES; i += 1) {
		const drawn = shuffled(rng, rest);
		const table = [...board, ...drawn.slice(0, missing)];
		const own = rankHand([...cards, ...table]);
		const results = Array.from({ length: others }, (_, at) => {
			const from = missing + at * 2;
			const theirs = rankHand([...drawn.slice(from, from + 2), ...table]);
			return own && theirs ? compareRanks(own, theirs) : 0;
		});
		const worst = Math.min(1, ...results);
		if (worst > 0) {
			won += 1;
		} else if (worst === 0) {
			won += 0.5;
		}
	}
	return won / TRIES;
}

/** The bet a bot raises to, or null when it would rather not raise. */
function raiseOf(
	hand: PokerHand,
	place: number,
	chance: number,
	rng: Rng
): number | null {
	const options = optionsOf(hand, place);
	if (!options || options.min === 0) {
		return null;
	}
	const live = hand.seats.filter((seat) => !seat.folded).length;
	const good = chance > Math.max(0.35, 1.5 / live) && rng() < RAISES;
	const bluffs = options.call === 0 && rng() < BLUFFS;
	if (!(good || bluffs)) {
		return null;
	}
	const pot = hand.seats.reduce((sum, seat) => sum + seat.coins, 0);
	const share = chance > ALL_IN ? 1 : 0.5;
	const wanted = hand.high + Math.floor((pot + options.call) * share);
	const to = Math.min(options.max, Math.max(options.min, wanted));
	return to > options.max / 2 && chance < ALL_IN ? null : to;
}

export function botMove(
	hand: PokerHand,
	place: number,
	known: Known,
	rng: Rng
): { move: PokerPlay; to?: number } {
	const options = optionsOf(hand, place);
	const seat = hand.seats.find((other) => other.place === place);
	if (!(options && seat)) {
		return { move: "fold" };
	}
	const others = hand.seats.filter((other) => !other.folded).length - 1;
	const chance = winChance(known, others, rng) + (NERVE[place] ?? 0);
	const to = raiseOf(hand, place, chance, rng);
	if (to !== null) {
		return { move: "raise", to };
	}
	const { call } = options;
	if (call === 0) {
		return { move: "check" };
	}
	const pot = hand.seats.reduce((sum, other) => sum + other.coins, 0);
	const price = call / (pot + call) + FEAR * (call / seat.stack);
	return { move: chance > price ? "call" : "fold" };
}

/** The table after the bot whose turn it is has played. */
export function playBot(game: Practice, rng: Rng): Practice {
	const { hand } = game;
	if (!hand || hand.turn === null) {
		return game;
	}
	const { move, to } = botMove(hand, hand.turn, knownTo(game, hand.turn), rng);
	return playPractice(game, move, to);
}
