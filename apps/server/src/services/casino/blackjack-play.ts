// How a blackjack round is played (#848): the deal, the moves, a missed turn
// and the dealer's hand, as plain steps from one state to the next. No
// database and no money here; ./blackjack.ts stores the state and moves the
// coins. The whole order of the cards is fixed by the deck: one card to each
// seat, one to the dealer, a second one to each seat, the hidden card of the
// dealer, then every card that is drawn.
import {
	type BlackjackPlay,
	blackjackPlays,
	dealerDraws,
	handPayout,
	handResult,
	insuranceCost,
	insurancePayout,
	isBlackjack,
	isBust,
	isFull,
} from "@hype/contracts/blackjack-rules";

export interface PlayHand {
	cards: string[];
	coins: number;
	done: boolean;
	doubled: boolean;
}

export interface PlaySeat {
	hands: PlayHand[];
	/** Coins on insurance; 0 when turned down, null while not answered. */
	insurance: number | null;
}

export interface PlayState {
	/** The cards of the dealer that lie open: one, until the round is over. */
	dealer: string[];
	/** Cards taken from the top of the deck. */
	drawn: number;
	phase: "ended" | "insurance" | "playing";
	/** In the order they are dealt to and play. */
	seats: PlaySeat[];
}

/** A deck is stored as one string, two letters for each card. */
export const cardAt = (deck: string, index: number): string => {
	const card = deck.slice(index * 2, index * 2 + 2);
	if (card.length !== 2) {
		throw new RangeError("The blackjack deck has no more cards");
	}
	return card;
};

/** Where the hidden card of the dealer is: after the first two of each seat. */
const hiddenIndex = (seats: number) => seats * 2 + 1;

/** The first hand that still has a move, or null. */
export function turnOf(
	seats: readonly PlaySeat[]
): { hand: number; position: number } | null {
	for (const [position, seat] of seats.entries()) {
		const hand = seat.hands.findIndex((row) => !row.done);
		if (hand >= 0) {
			return { hand, position };
		}
	}
	return null;
}

/** Does this seat still have to answer the insurance question? */
export const asksInsurance = (seat: PlaySeat): boolean =>
	seat.insurance === null && insuranceCost(seat.hands[0]?.coins ?? 0) > 0;

/** Only a hand that is not bust and not a blackjack is played out against. */
const needsDealer = (seat: PlaySeat): boolean =>
	seat.hands.some(
		({ cards }) =>
			!(isBust(cards) || (seat.hands.length === 1 && isBlackjack(cards)))
	);

/** The dealer turns the hidden card and draws to 17 when a hand is left. */
function end(state: PlayState, deck: string): PlayState {
	let { drawn } = state;
	const dealer = [
		...state.dealer.slice(0, 1),
		cardAt(deck, hiddenIndex(state.seats.length)),
	];
	if (state.seats.some(needsDealer)) {
		while (dealerDraws(dealer)) {
			dealer.push(cardAt(deck, drawn));
			drawn += 1;
		}
	}
	return { ...state, dealer, drawn, phase: "ended" };
}

/** Go on to the next hand with a move, or to the end. */
const goOn = (state: PlayState, deck: string): PlayState =>
	turnOf(state.seats) ? { ...state, phase: "playing" } : end(state, deck);

/** The dealer looks at the hidden card: a blackjack ends the round at once. */
function look(state: PlayState, deck: string): PlayState {
	const [open = ""] = state.dealer;
	const hidden = cardAt(deck, hiddenIndex(state.seats.length));
	return isBlackjack([open, hidden]) ? end(state, deck) : goOn(state, deck);
}

/** Betting is over: two cards to each seat, in the order they sat down. */
export function deal(deck: string, bets: readonly number[]): PlayState {
	const count = bets.length;
	const seats = bets.map((coins, i): PlaySeat => {
		const cards = [cardAt(deck, i), cardAt(deck, count + 1 + i)];
		return {
			hands: [{ cards, coins, done: isFull(cards), doubled: false }],
			insurance: null,
		};
	});
	const open = cardAt(deck, count);
	const state: PlayState = {
		dealer: [open],
		drawn: count * 2 + 2,
		phase: "playing",
		seats,
	};
	if (open.startsWith("A") && seats.some(asksInsurance)) {
		return { ...state, phase: "insurance" };
	}
	return look(state, deck);
}

const withSeat = (
	state: PlayState,
	position: number,
	change: (seat: PlaySeat) => PlaySeat
): PlayState => ({
	...state,
	seats: state.seats.map((seat, i) => (i === position ? change(seat) : seat)),
});

/** One answer to the insurance question; the last one ends it. */
export function answerInsurance(
	state: PlayState,
	position: number,
	coins: number,
	deck: string
): PlayState {
	const next = withSeat(state, position, (seat) => ({
		...seat,
		insurance: coins,
	}));
	return next.seats.some(asksInsurance) ? next : look(next, deck);
}

/** The hands of a seat after `play` on hand `at`, and the cards it took. */
function playHand(
	hands: readonly PlayHand[],
	at: number,
	play: BlackjackPlay,
	next: (offset: number) => string
): { hands: PlayHand[]; took: number } {
	const hand = hands[at] as PlayHand;
	const put = (...rows: PlayHand[]) => [
		...hands.slice(0, at),
		...rows,
		...hands.slice(at + 1),
	];
	if (play === "stand") {
		return { hands: put({ ...hand, done: true }), took: 0 };
	}
	if (play === "split") {
		// Two aces get one card each and that is all.
		const aces = hand.cards.every((card) => card.startsWith("A"));
		const rows = hand.cards.map((card, i): PlayHand => {
			const cards = [card, next(i)];
			return { ...hand, cards, done: aces || isFull(cards) };
		});
		return { hands: put(...rows), took: rows.length };
	}
	const cards = [...hand.cards, next(0)];
	const doubled = play === "double";
	return {
		hands: put({
			cards,
			coins: doubled ? hand.coins * 2 : hand.coins,
			done: doubled || isFull(cards),
			doubled,
		}),
		took: 1,
	};
}

/** The move of the seat whose turn it is; null when the rules forbid it. */
export function playMove(
	state: PlayState,
	play: BlackjackPlay,
	deck: string
): PlayState | null {
	const turn = turnOf(state.seats);
	const seat = turn && state.seats[turn.position];
	if (!(turn && seat && blackjackPlays(seat.hands, turn.hand).includes(play))) {
		return null;
	}
	const { hands, took } = playHand(seat.hands, turn.hand, play, (offset) =>
		cardAt(deck, state.drawn + offset)
	);
	const next = withSeat(state, turn.position, (row) => ({ ...row, hands }));
	return goOn({ ...next, drawn: state.drawn + took }, deck);
}

/**
 * Time is up: whoever did not answer is not insured, and the seat whose turn
 * it is stands with every hand it has left.
 */
export function missTurn(state: PlayState, deck: string): PlayState {
	if (state.phase === "insurance") {
		const seats = state.seats.map((seat) => ({
			...seat,
			insurance: seat.insurance ?? 0,
		}));
		return look({ ...state, seats }, deck);
	}
	const turn = turnOf(state.seats);
	const next = turn
		? withSeat(state, turn.position, (seat) => ({
				...seat,
				hands: seat.hands.map((hand) => ({ ...hand, done: true })),
			}))
		: state;
	return goOn(next, deck);
}

/* ---------------------------------- coins --------------------------------- */

export interface SeatBet {
	coins: number;
	payout: number;
	spot: string;
}

const HAND_SPOTS = ["hand", "split"];

/** The coins of a seat by what they are on, and what each gave back. */
export function seatBets(seat: PlaySeat, dealer: string[] | null): SeatBet[] {
	const split = seat.hands.length > 1;
	const bets = seat.hands.map(
		({ cards, coins }, i): SeatBet => ({
			coins,
			payout: dealer ? handPayout(handResult(cards, dealer, split), coins) : 0,
			spot: HAND_SPOTS[i] ?? "split",
		})
	);
	const insured = seat.insurance ?? 0;
	if (insured > 0) {
		bets.push({
			coins: insured,
			payout: dealer ? insurancePayout(insured, dealer) : 0,
			spot: "insurance",
		});
	}
	return bets;
}

export const totalOf = (
	bets: readonly SeatBet[],
	what: "coins" | "payout"
): number => bets.reduce((sum, bet) => sum + bet[what], 0);
