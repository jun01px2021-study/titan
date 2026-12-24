// What a poker hand is worth (#848): the best five of up to seven cards, how
// two hands compare, and the name of a hand. Read by the server, which pays by
// it, and by the page. Free of imports (zod-free.test.ts). A card is two
// letters, rank and suit, as in ./blackjack-rules: "Ah", "Tc".

const ORDER = "23456789TJQKA";
const ACE = 14;
const FIVE = 5;

/** From the weakest to the strongest. */
export const POKER_HANDS = [
	"high-card",
	"pair",
	"two-pair",
	"three",
	"straight",
	"flush",
	"full-house",
	"four",
	"straight-flush",
] as const;
export type PokerHandName = (typeof POKER_HANDS)[number];

export interface PokerRank {
	/** The five cards that count, the ones that decide first. */
	cards: string[];
	name: PokerHandName;
	/** The place of the name in `POKER_HANDS`, then the values in order. */
	score: number[];
}

/** 2 to 14; the ace is 14 here and also the 1 of a five high straight. */
const rankValue = (card: string): number => ORDER.indexOf(card.charAt(0)) + 2;

/** Every way to take five of the cards, each once. */
function fives(cards: readonly string[], from = 0): string[][] {
	if (cards.length <= FIVE) {
		return [[...cards]];
	}
	return cards.slice(from).flatMap((_, i) =>
		fives(
			cards.filter((__, at) => at !== from + i),
			from + i
		)
	);
}

/** The high card of a straight, or 0. The highest value comes first. */
function straightTop(values: readonly number[]): number {
	const [first = 0, second = 0] = values;
	if (new Set(values).size < FIVE) {
		return 0;
	}
	if (first - (values.at(-1) ?? 0) === FIVE - 1) {
		return first;
	}
	return first === ACE && second === FIVE ? FIVE : 0;
}

/** The name by how often each value is there: [3, 2] is a full house. */
function groupName([first = 0, second = 0]: readonly number[]): PokerHandName {
	if (first === 4) {
		return "four";
	}
	if (first === 3) {
		return second === 2 ? "full-house" : "three";
	}
	if (first === 2) {
		return second === 2 ? "two-pair" : "pair";
	}
	return "high-card";
}

function nameOf(
	counts: readonly number[],
	straight: boolean,
	flush: boolean
): PokerHandName {
	if (straight && flush) {
		return "straight-flush";
	}
	if (straight) {
		return "straight";
	}
	return flush ? "flush" : groupName(counts);
}

/** What exactly five cards are worth. */
function rankFive(cards: readonly string[]): PokerRank {
	const count = (value: number) =>
		cards.filter((card) => rankValue(card) === value).length;
	const sorted = [...cards].sort(
		(a, b) =>
			count(rankValue(b)) - count(rankValue(a)) || rankValue(b) - rankValue(a)
	);
	const values = [...new Set(sorted.map(rankValue))];
	const top = straightTop(values);
	const flush = cards.every((card) => card.charAt(1) === cards[0]?.charAt(1));
	const name = nameOf(values.map(count), top > 0, flush);
	// In a five high straight the ace is the lowest card, not the highest.
	const wheel = top === FIVE;
	return {
		cards: wheel ? [...sorted.slice(1), ...sorted.slice(0, 1)] : sorted,
		name,
		score: [POKER_HANDS.indexOf(name), ...(top > 0 ? [top] : values)],
	};
}

/** Over 0 when `a` wins, under 0 when `b` wins, 0 when they share the pot. */
export function compareRanks(
	a: Pick<PokerRank, "score">,
	b: Pick<PokerRank, "score">
): number {
	const at = a.score.findIndex((value, i) => value !== b.score[i]);
	return at < 0 ? 0 : (a.score[at] ?? 0) - (b.score[at] ?? 0);
}

/** The best five of five to seven cards; null with fewer. */
export function rankHand(cards: readonly string[]): PokerRank | null {
	if (cards.length < FIVE) {
		return null;
	}
	return fives(cards)
		.map(rankFive)
		.reduce((best, rank) => (compareRanks(rank, best) > 0 ? rank : best));
}

const VALUE_NAMES: Record<number, string> = {
	10: "10",
	11: "jack",
	12: "queen",
	13: "king",
	14: "ace",
};

const one = (value = 0) => VALUE_NAMES[value] ?? String(value);
const many = (value = 0) => `${one(value)}s`;

/** "Full house, kings over 10s" */
export function rankText({ name, score }: PokerRank): string {
	const [, first, second] = score;
	switch (name) {
		case "pair":
			return `Pair of ${many(first)}`;
		case "two-pair":
			return `Two pair, ${many(first)} and ${many(second)}`;
		case "three":
			return `Three ${many(first)}`;
		case "straight":
			return `Straight, ${one(first)} high`;
		case "flush":
			return `Flush, ${one(first)} high`;
		case "full-house":
			return `Full house, ${many(first)} over ${many(second)}`;
		case "four":
			return `Four ${many(first)}`;
		case "straight-flush":
			return first === ACE
				? "Royal flush"
				: `Straight flush, ${one(first)} high`;
		default:
			return `High card, ${one(first)}`;
	}
}
