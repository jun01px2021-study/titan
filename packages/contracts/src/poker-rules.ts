// The rules of the poker tables (#848), No Limit Texas Hold'em: the tables,
// the places, the blinds and the betting rounds. Read by the server, which
// plays by it, and by the page. Free of imports (zod-free.test.ts). What a hand
// is worth is in ./poker-ranks, who wins the pots in ./poker-pots. Nothing here
// knows a card.
//
// A place is the number of a chair at the table, 0 first, clockwise. `stack`
// and `coins` of all seats together never change inside a hand.

/** The tables, by stake. Each has its own chairs and its own hand. */
export const POKER_TABLES = ["scrap", "reclaimed", "refined"] as const;
export type PokerTable = (typeof POKER_TABLES)[number];

export const POKER_TABLE_NAMES: Record<PokerTable, string> = {
	reclaimed: "Reclaimed",
	refined: "Refined",
	scrap: "Scrap",
};

export interface PokerLimits {
	/** The big blind: also the smallest bet. */
	big: number;
	/** The least and the most Lucky Coins somebody has after buying in. */
	max: number;
	min: number;
	small: number;
}

export const POKER_LIMITS: Record<PokerTable, PokerLimits> = {
	reclaimed: { big: 10, max: 1000, min: 200, small: 5 },
	refined: { big: 50, max: 5000, min: 1000, small: 25 },
	scrap: { big: 2, max: 200, min: 40, small: 1 },
};

/** Chairs at one table. */
export const POKER_SEATS = 6;
/** For one move. Every move starts it again. */
export const POKER_TURN_MS = 25_000;
/** From the end of a hand, or the second player, to the next deal. */
export const POKER_PAUSE_MS = 8000;
/** Hands in a row a player may miss before their chair is given away. */
export const POKER_MISSES = 2;
/** How long a chair is kept for a player who sits out. */
export const POKER_BREAK_MS = 10 * 60_000;

export const isPokerTable = (value: unknown): value is PokerTable =>
	POKER_TABLES.includes(value as PokerTable);

/** Why a stack of `stack` coins is not allowed after buying in, or null. */
export function buyInError(table: PokerTable, stack: number): string | null {
	const { max, min } = POKER_LIMITS[table];
	const count = (n: number) => n.toLocaleString("en-US");
	if (stack < min) {
		return `You need at least ${count(min)} Lucky Coins at this table.`;
	}
	if (stack > max) {
		return `You can bring at most ${count(max)} Lucky Coins to this table.`;
	}
	return null;
}

/* --------------------------------- places --------------------------------- */

export interface PokerPlaces {
	/** Pays the big blind. */
	big: number;
	button: number;
	/** Pays the small blind; nobody does when that chair is not in the hand. */
	small: number;
}

/** Chairs from one place on to the other, 1 to 6: a full lap to itself. */
export const chairsOn = (from: number, to: number): number =>
	(to - from + POKER_SEATS) % POKER_SEATS || POKER_SEATS;

/** The next of `places` clockwise from `from`. */
const nextOf = (places: readonly number[], from: number): number =>
	places.reduce((best, place) =>
		chairsOn(from, place) < chairsOn(from, best) ? place : best
	);

/**
 * Who has the button and the blinds in the next hand of at least two players.
 * The big blind goes one player on every hand, so nobody skips it or pays it
 * twice. The small blind is where the big blind was, and the button where the
 * small blind was, also when that player has left (a dead button). With two
 * players the button pays the small blind.
 */
export function nextPlaces(
	places: readonly number[],
	last: PokerPlaces | null
): PokerPlaces {
	if (!last) {
		const button = places[0] ?? 0;
		const small = places.length === 2 ? button : nextOf(places, button);
		return { big: nextOf(places, small), button, small };
	}
	const big = nextOf(places, last.big);
	if (places.length === 2) {
		const button = nextOf(places, big);
		return { big, button, small: button };
	}
	const small = last.big;
	const behind =
		last.small !== big &&
		chairsOn(last.small, small) < chairsOn(last.small, big);
	// After a hand of two players the old small blind can sit in the wrong
	// place: then the button is the player before the small blind.
	const others = places.filter((place) => place !== big && place !== small);
	const button = behind
		? last.small
		: others.reduce((best, place) =>
				chairsOn(place, small) < chairsOn(best, small) ? place : best
			);
	return { big, button, small };
}

/* --------------------------------- a hand --------------------------------- */

export interface PokerSeatState {
	/** Made a decision in this betting round. */
	acted: boolean;
	/** Lucky Coins put in in this betting round. */
	bet: number;
	/** Lucky Coins put in in the whole hand. */
	coins: number;
	folded: boolean;
	place: number;
	/** Lucky Coins left in front of the player. */
	stack: number;
}

export interface PokerHand {
	/** Who bet or raised last in this betting round: shows first at the end. */
	aggressor: number | null;
	/** The big blind of the table. */
	big: number;
	/** Cards on the board: 0, 3, 4 or 5. */
	board: number;
	/** The bet to match in this betting round. */
	high: number;
	/** How the hand ended; null while somebody has to act. */
	over: "folds" | "showdown" | null;
	/** The last full raise: the next one is at least as big. */
	raise: number;
	/** In the order they are dealt to: the first left of the button first. */
	seats: PokerSeatState[];
	/** The place of the player who has to act. */
	turn: number | null;
}

const isLive = (seat: PokerSeatState) => !seat.folded;
/** Has cards and coins, so can still bet. */
const canBet = (seat: PokerSeatState) => isLive(seat) && seat.stack > 0;

const seatAt = (hand: PokerHand, place: number | null) =>
	hand.seats.find((seat) => seat.place === place);

/** Can anybody but `seat` still put coins in? */
const othersBet = (hand: PokerHand, seat: PokerSeatState): boolean =>
	hand.seats.some((other) => other !== seat && canBet(other));

/**
 * What this seat has to match. When everybody else is all in, no more than
 * the biggest of their bets: the rest would come straight back.
 */
function toMatch(hand: PokerHand, seat: PokerSeatState): number {
	if (othersBet(hand, seat)) {
		return hand.high;
	}
	return Math.max(
		0,
		...hand.seats
			.filter((other) => other !== seat && isLive(other))
			.map((other) => other.bet)
	);
}

const hasToAct = (hand: PokerHand, seat: PokerSeatState): boolean =>
	canBet(seat) &&
	(seat.bet < toMatch(hand, seat) || (!seat.acted && othersBet(hand, seat)));

/** The seats clockwise from the one after `place`, that one last. */
const seatsAfter = (hand: PokerHand, place: number): PokerSeatState[] =>
	[...hand.seats].sort(
		(a, b) => chairsOn(place, a.place) - chairsOn(place, b.place)
	);

/** Close a betting round: deal on, or end when nobody can bet any more. */
function nextStreet(hand: PokerHand): PokerHand {
	if (hand.board === 5 || hand.seats.filter(canBet).length < 2) {
		return { ...hand, board: 5, over: "showdown", turn: null };
	}
	return {
		...hand,
		aggressor: null,
		board: hand.board === 0 ? 3 : hand.board + 1,
		high: 0,
		raise: hand.big,
		seats: hand.seats.map((seat) => ({ ...seat, acted: false, bet: 0 })),
		turn: hand.seats.find(canBet)?.place ?? null,
	};
}

/** Find who is next after `place`, or close the betting round. */
function goOn(hand: PokerHand, place: number): PokerHand {
	if (hand.seats.filter(isLive).length < 2) {
		return { ...hand, over: "folds", turn: null };
	}
	const next = seatsAfter(hand, place).find((seat) => hasToAct(hand, seat));
	return next ? { ...hand, turn: next.place } : nextStreet(hand);
}

export interface PokerPlayer {
	/** Came in between the blinds: pays a big blind for the first hand. */
	owes: boolean;
	place: number;
	stack: number;
}

/** Deal two cards to everybody and take the blinds. */
export function startHand(
	players: readonly PokerPlayer[],
	{ big: bigPlace, button, small: smallPlace }: PokerPlaces,
	{ big, small }: Pick<PokerLimits, "big" | "small">
): PokerHand {
	const blindOf = ({ owes, place }: PokerPlayer): number => {
		if (place === smallPlace) {
			return small;
		}
		return owes || place === bigPlace ? big : 0;
	};
	const seats = players
		.map((player): PokerSeatState => {
			const bet = Math.min(player.stack, blindOf(player));
			return {
				acted: false,
				bet,
				coins: bet,
				folded: false,
				place: player.place,
				stack: player.stack - bet,
			};
		})
		.sort((a, b) => chairsOn(button, a.place) - chairsOn(button, b.place));
	return goOn(
		{
			aggressor: null,
			big,
			board: 0,
			high: big,
			over: null,
			raise: big,
			seats,
			turn: null,
		},
		bigPlace
	);
}

/* ---------------------------------- moves --------------------------------- */

export const POKER_PLAYS = ["fold", "check", "call", "raise"] as const;
export type PokerPlay = (typeof POKER_PLAYS)[number];

export interface PokerOptions {
	/** Coins a call costs; 0 means checking is free. */
	call: number;
	/** The biggest bet of this betting round: all in. */
	max: number;
	/** The smallest bet or raise, as the whole bet; 0 when there is none. */
	min: number;
}

/**
 * What the player at `place` can do, or null when it is not their turn. Who
 * has acted may raise again only against a full raise: an all in below that
 * does not open the betting again.
 */
export function optionsOf(hand: PokerHand, place: number): PokerOptions | null {
	const seat = seatAt(hand, place);
	if (!seat || hand.turn !== place) {
		return null;
	}
	const call = Math.min(
		seat.stack,
		Math.max(0, toMatch(hand, seat) - seat.bet)
	);
	const max = seat.bet + seat.stack;
	const open = !seat.acted || hand.high - seat.bet >= hand.raise;
	const raises = open && seat.stack > call && othersBet(hand, seat);
	return {
		call,
		max,
		min: raises ? Math.min(max, hand.high + hand.raise) : 0,
	};
}

/** The hand after the seat at `place` put in coins up to `bet`. */
function putIn(hand: PokerHand, place: number, bet: number): PokerHand {
	return {
		...hand,
		seats: hand.seats.map((seat) =>
			seat.place === place
				? {
						...seat,
						acted: true,
						bet,
						coins: seat.coins + bet - seat.bet,
						stack: seat.stack - (bet - seat.bet),
					}
				: seat
		),
	};
}

/** `to` is the whole bet of this betting round, not what is added to it. */
function raiseTo(hand: PokerHand, place: number, to: number): PokerHand {
	return {
		...putIn(hand, place, to),
		aggressor: place,
		high: to,
		raise: Math.max(hand.raise, to - hand.high),
	};
}

/**
 * The hand after a move of the player whose turn it is, or null when the
 * rules do not allow it.
 */
export function playMove(
	hand: PokerHand,
	move: PokerPlay,
	to = 0
): PokerHand | null {
	const { turn } = hand;
	const seat = seatAt(hand, turn);
	const options = turn === null ? null : optionsOf(hand, turn);
	if (!(seat && options)) {
		return null;
	}
	const { place } = seat;
	switch (move) {
		case "fold":
			return foldSeat(hand, place);
		case "check":
			return options.call === 0
				? goOn(putIn(hand, place, seat.bet), place)
				: null;
		case "call":
			return options.call > 0
				? goOn(putIn(hand, place, seat.bet + options.call), place)
				: null;
		default:
			return Number.isSafeInteger(to) &&
				options.min > 0 &&
				to >= options.min &&
				to <= options.max
				? goOn(raiseTo(hand, place, to), place)
				: null;
	}
}

/**
 * Fold the seat at `place`, also when it is not its turn (the player leaves).
 * Whoever had to act still has to, unless the fold decided it.
 */
export function foldSeat(hand: PokerHand, place: number): PokerHand {
	const next = {
		...hand,
		seats: hand.seats.map((seat) =>
			seat.place === place ? { ...seat, acted: true, folded: true } : seat
		),
	};
	const turn = seatAt(next, hand.turn);
	const waits = turn && hasToAct(next, turn);
	return waits && next.seats.filter(isLive).length > 1
		? next
		: goOn(next, hand.turn ?? place);
}

/** The turn ran out: check when that is free, else fold. */
export function missTurn(hand: PokerHand): PokerHand {
	const free = hand.turn !== null && optionsOf(hand, hand.turn)?.call === 0;
	return playMove(hand, free ? "check" : "fold") ?? hand;
}
