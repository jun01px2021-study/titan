// The rules of the blackjack tables (#848): the cards, what a hand is worth,
// the moves a player has, what each result pays and the limits of each table.
// Read by the server and the page. Free of imports (zod-free.test.ts).

/** The tables, by stake. Each has its own round. */
export const BLACKJACK_TABLES = ["scrap", "reclaimed", "refined"] as const;
export type BlackjackTable = (typeof BLACKJACK_TABLES)[number];

export const BLACKJACK_TABLE_NAMES: Record<BlackjackTable, string> = {
	reclaimed: "Reclaimed",
	refined: "Refined",
	scrap: "Scrap",
};

export interface BlackjackLimits {
	/** The least and the most Lucky Coins one player bets before the deal. */
	max: number;
	min: number;
}

export const BLACKJACK_LIMITS: Record<BlackjackTable, BlackjackLimits> = {
	reclaimed: { max: 500, min: 10 },
	refined: { max: 5000, min: 100 },
	scrap: { max: 50, min: 1 },
};

/** From the first bet of a round to the deal. */
export const BLACKJACK_BETTING_MS = 15_000;
/** To answer the insurance question, everybody at the same time. */
export const BLACKJACK_INSURANCE_MS = 10_000;
/** For one move. Every move starts it again. */
export const BLACKJACK_TURN_MS = 20_000;
/** Seats at one table. */
export const BLACKJACK_SEATS = 7;
export const BLACKJACK_DECKS = 6;

/** The dealer takes cards below this and stands from it, soft or hard. */
export const BLACKJACK_DEALER_STANDS = 17;
const BEST = 21;

/* ---------------------------------- cards --------------------------------- */

const RANKS = "A23456789TJQK";
const SUITS = "shdc";

export type BlackjackSuit = "clubs" | "diamonds" | "hearts" | "spades";

const SUIT_NAMES: Record<string, BlackjackSuit> = {
	c: "clubs",
	d: "diamonds",
	h: "hearts",
	s: "spades",
};

const RANK_NAMES: Record<string, string> = {
	A: "Ace",
	J: "Jack",
	K: "King",
	Q: "Queen",
	T: "10",
};

/** A card is two letters, rank and suit: "Ah" is the ace of hearts. */
export const isCard = (card: string): boolean =>
	card.length === 2 &&
	RANKS.includes(card.charAt(0)) &&
	SUITS.includes(card.charAt(1));

export const cardSuit = (card: string): BlackjackSuit =>
	SUIT_NAMES[card.charAt(1)] ?? "spades";

/** What stands on the card: "A", "10", "K". */
export const cardRank = (card: string): string =>
	card.startsWith("T") ? "10" : card.charAt(0);

/** "Ace of hearts" */
export function cardName(card: string): string {
	const rank = card.charAt(0);
	return `${RANK_NAMES[rank] ?? rank} of ${cardSuit(card)}`;
}

/** The six decks, in order, before they are shuffled. */
export const blackjackDecks = (): string[] =>
	Array.from({ length: BLACKJACK_DECKS }, () =>
		[...SUITS].flatMap((suit) => [...RANKS].map((rank) => rank + suit))
	).flat();

/** "AhTc" as ["Ah", "Tc"]. */
export const splitCards = (cards: string): string[] =>
	cards.match(/../gu) ?? [];

/** An ace counts 1 here; `handValue` makes it 11 where that helps. */
export function cardPoints(card: string): number {
	const rank = card.charAt(0);
	if (rank === "A") {
		return 1;
	}
	return Number(rank) || 10;
}

/* ---------------------------------- hands --------------------------------- */

export interface BlackjackHandValue {
	/** An ace counts 11 in it, so one more card can never break it. */
	soft: boolean;
	total: number;
}

export function handValue(cards: readonly string[]): BlackjackHandValue {
	const hard = cards.reduce((sum, card) => sum + cardPoints(card), 0);
	const soft = hard + 10 <= BEST && cards.some((card) => card.startsWith("A"));
	return { soft, total: soft ? hard + 10 : hard };
}

/** "17", "Soft 17", "Bust, 24" or "Blackjack". */
export function handLabel(cards: readonly string[], split = false): string {
	const { soft, total } = handValue(cards);
	if (total > BEST) {
		return `Bust, ${total}`;
	}
	if (!split && isBlackjack(cards)) {
		return "Blackjack";
	}
	return soft && total < BEST ? `Soft ${total}` : String(total);
}

/** 21 with the first two cards. After a split it is a plain 21. */
export const isBlackjack = (cards: readonly string[]): boolean =>
	cards.length === 2 && handValue(cards).total === BEST;

export const isBust = (cards: readonly string[]): boolean =>
	handValue(cards).total > BEST;

/** Nothing more to decide: 21 or over it. */
export const isFull = (cards: readonly string[]): boolean =>
	handValue(cards).total >= BEST;

export const dealerDraws = (cards: readonly string[]): boolean =>
	handValue(cards).total < BLACKJACK_DEALER_STANDS;

/* ---------------------------------- moves --------------------------------- */

export const BLACKJACK_PLAYS = ["hit", "stand", "double", "split"] as const;
export type BlackjackPlay = (typeof BLACKJACK_PLAYS)[number];

export interface BlackjackHandState {
	cards: readonly string[];
	/** Lucky Coins on this hand, a double counted in. */
	coins: number;
	/** Stood, doubled, bust or 21: it takes no more cards. */
	done: boolean;
}

/**
 * What a player can do with hand `at` of their hands. Double on any first two
 * cards, also after a split; split once, two cards worth the same.
 */
export function blackjackPlays(
	hands: readonly BlackjackHandState[],
	at: number
): BlackjackPlay[] {
	const hand = hands[at];
	if (!hand || hand.done) {
		return [];
	}
	const [first, second, ...more] = hand.cards;
	const plays: BlackjackPlay[] = ["hit", "stand"];
	if (first && second && more.length === 0) {
		plays.push("double");
		if (hands.length === 1 && cardPoints(first) === cardPoints(second)) {
			plays.push("split");
		}
	}
	return plays;
}

/** Lucky Coins a move costs: double and split match the hand. */
export const playCost = (
	play: BlackjackPlay,
	hand: Pick<BlackjackHandState, "coins">
): number => (play === "double" || play === "split" ? hand.coins : 0);

/** Insurance costs half the bet, rounded down; 0 when the bet is too small. */
export const insuranceCost = (bet: number): number => Math.floor(bet / 2);

/* --------------------------------- payouts -------------------------------- */

export type BlackjackResult = "blackjack" | "bust" | "lose" | "push" | "win";

/** How a finished hand ends against the finished hand of the dealer. */
export function handResult(
	cards: readonly string[],
	dealer: readonly string[],
	split: boolean
): BlackjackResult {
	if (isBust(cards)) {
		return "bust";
	}
	const natural = !split && isBlackjack(cards);
	if (isBlackjack(dealer)) {
		return natural ? "push" : "lose";
	}
	if (natural) {
		return "blackjack";
	}
	const mine = handValue(cards).total;
	const theirs = handValue(dealer).total;
	if (theirs > BEST || mine > theirs) {
		return "win";
	}
	return mine === theirs ? "push" : "lose";
}

/**
 * What a hand gives back, the coins put in included: a blackjack pays 3 to 2,
 * rounded down to whole coins, a win pays the same again, a push gives the bet
 * back and a lost hand gives nothing.
 */
export function handPayout(result: BlackjackResult, coins: number): number {
	switch (result) {
		case "blackjack":
			return coins + Math.floor((coins * 3) / 2);
		case "win":
			return coins * 2;
		case "push":
			return coins;
		default:
			return 0;
	}
}

/** Insurance pays 2 to 1 when the dealer has a blackjack, and is lost else. */
export const insurancePayout = (
	coins: number,
	dealer: readonly string[]
): number => (isBlackjack(dealer) ? coins * 3 : 0);

/* --------------------------------- limits --------------------------------- */

export const isBlackjackTable = (value: unknown): value is BlackjackTable =>
	BLACKJACK_TABLES.includes(value as BlackjackTable);

/** Why a bet of `coins` before the deal is not allowed here, or null. */
export function blackjackLimitError(
	table: BlackjackTable,
	coins: number
): string | null {
	const { max, min } = BLACKJACK_LIMITS[table];
	const count = (n: number) => n.toLocaleString("en-US");
	if (coins < min) {
		return `The smallest bet at this table is ${count(min)}.`;
	}
	if (coins > max) {
		return `The most you can bet on a round here is ${count(max)}.`;
	}
	return null;
}
