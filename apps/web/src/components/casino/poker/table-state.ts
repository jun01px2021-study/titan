// What the poker page works out from an answer of the server (#848): the hand
// to show, the pots, what the viewer can do and how many coins fit. Free of
// React (table-state.test.ts). The rules are in @hype/contracts/poker-rules.
import type { PokerEnded, PokerSeat, PokerView } from "@hype/contracts/poker";
import { type PokerPot, potsOf } from "@hype/contracts/poker-pots";
import {
	compareRanks,
	type PokerRank,
	rankHand,
} from "@hype/contracts/poker-ranks";
import {
	chairsOn,
	optionsOf,
	POKER_LIMITS,
	POKER_SEATS,
	type PokerHand,
	type PokerOptions,
	type PokerTable,
} from "@hype/contracts/poker-rules";

/** How long the last hand stays on a table that waits for a second player. */
const LAST_MS = 60_000;

type SeatHand = NonNullable<PokerSeat["hand"]>;
type PlayedSeat = PokerSeat & { hand: SeatHand };

const isDealtIn = (seat: PokerSeat): seat is PlayedSeat => seat.hand !== null;

/** Has cards that can still win. */
export const isLive = (seat: PokerSeat): boolean =>
	seat.hand !== null && !seat.hand.folded;

export const seatAt = (
	seats: readonly PokerSeat[],
	place: number | null
): PokerSeat | null => seats.find((seat) => seat.place === place) ?? null;

/* ------------------------------ what to show ------------------------------ */

export interface ShownTable {
	board: readonly string[];
	button: number | null;
	/** One for each place; null where the chair is free. */
	chairs: readonly (PokerSeat | null)[];
	/** The hand whose result is on the table, or null. */
	ended: PokerEnded | null;
	/** The number of the hand on the table. */
	number: number;
}

const PLACES = Array.from({ length: POKER_SEATS }, (_, place) => place);

/** The last hand, while the table waits for the next one. */
function resultOf({ last, now, round }: PokerView): PokerEnded | null {
	if (round.playing || !last) {
		return null;
	}
	const age = Date.parse(now) - Date.parse(last.settledAt);
	return age < LAST_MS ? last : null;
}

/**
 * The hand that runs, else the result of the last one. Its cards and coins are
 * shown at the chairs of the players who still sit there.
 */
export function shownTable(view: PokerView): ShownTable {
	const { round } = view;
	const ended = resultOf(view);
	const chairs = PLACES.map((place) => {
		const seat = seatAt(round.seats, place);
		const played = ended ? seatAt(ended.seats, place) : null;
		const same = seat?.user && seat.user.id === played?.user?.id;
		return seat && played && same ? { ...seat, hand: played.hand } : seat;
	});
	return {
		board: ended ? ended.board : round.board,
		button: ended ? ended.button : round.button,
		chairs,
		ended,
		number: ended ? ended.number : round.number,
	};
}

/** Where a chair is around the table: 0 is the near side, then clockwise. */
export const slotOf = (place: number, mine: number | null): number =>
	(place - (mine ?? 0) + POKER_SEATS) % POKER_SEATS;

/** Players who are dealt into the next hand. */
export const readyCount = (seats: readonly PokerSeat[]): number =>
	seats.filter((seat) => !seat.out && seat.stack > 0).length;

/** "Small blind" or "Big blind" while that is all a player has put in. */
export function blindOf(
	{ board, playing }: PokerView["round"],
	{ hand, stack }: PokerSeat,
	table: PokerTable
): string | null {
	if (!(playing && hand) || board.length > 0 || hand.acted || stack === 0) {
		return null;
	}
	const { big, small } = POKER_LIMITS[table];
	if (hand.bet === big) {
		return "Big blind";
	}
	return hand.bet === small ? "Small blind" : null;
}

/* -------------------------------- the pots -------------------------------- */

interface ShownPots {
	/** The main pot and the side pots; empty while there is only one pot. */
	parts: readonly PokerPot[];
	/** Everything that was put in, the bets of this betting round too. */
	total: number;
}

/** `open`: the bets in front of the players are not in the pots yet. */
export function potsAt(
	seats: readonly (PokerSeat | null)[],
	open: boolean
): ShownPots {
	const played = seats.flatMap((seat) =>
		seat && isDealtIn(seat) ? [seat] : []
	);
	const parts = potsOf(
		played.map(({ hand, place }) => ({
			coins: open ? hand.coins - hand.bet : hand.coins,
			folded: hand.folded,
			place,
		}))
	);
	return {
		parts: parts.length > 1 ? parts : [],
		total: played.reduce((sum, { hand }) => sum + hand.coins, 0),
	};
}

export interface PokerWinner {
	payout: number;
	/** Null when everybody else folded: no card was shown. */
	rank: PokerRank | null;
	seat: PokerSeat;
}

/** Who got coins from the pots, the best hand first. */
export function winnersOf({ board, seats }: PokerEnded): PokerWinner[] {
	const winners = seats.flatMap((seat): PokerWinner[] =>
		seat.hand && seat.hand.payout > 0
			? [
					{
						payout: seat.hand.payout,
						rank:
							seat.hand.cards.length > 0
								? rankHand([...seat.hand.cards, ...board])
								: null,
						seat,
					},
				]
			: []
	);
	return winners.sort((a, b) =>
		a.rank && b.rank ? compareRanks(b.rank, a.rank) : b.payout - a.payout
	);
}

/** The cards of the best hand that was shown; more hands when they share. */
export function winningCards(ended: PokerEnded): ReadonlySet<string> {
	const ranks = winnersOf(ended).flatMap(({ rank }) => (rank ? [rank] : []));
	const [best] = ranks;
	return new Set(
		ranks
			.filter((rank) => best && compareRanks(rank, best) === 0)
			.flatMap(({ cards }) => cards)
	);
}

/* ------------------------------ what is asked ----------------------------- */

/** The hand that runs, as the rules read it. */
function handOfView({ round, table }: PokerView): PokerHand | null {
	const { button } = round;
	if (!round.playing || button === null) {
		return null;
	}
	const seats = round.seats
		.filter(isDealtIn)
		.sort((a, b) => chairsOn(button, a.place) - chairsOn(button, b.place));
	return {
		aggressor: null,
		big: POKER_LIMITS[table].big,
		board: round.board.length,
		high: round.high,
		over: null,
		raise: round.raise,
		seats: seats.map(({ hand, place, stack }) => ({
			acted: hand.acted,
			bet: hand.bet,
			coins: hand.coins,
			folded: hand.folded,
			place,
			stack,
		})),
		turn: round.turn,
	};
}

/** What the viewer can do now, or null when it is not their turn. */
export function ownOptions(view: PokerView): PokerOptions | null {
	const hand = handOfView(view);
	return hand && view.mine !== null ? optionsOf(hand, view.mine) : null;
}

/* ------------------------------- the raise -------------------------------- */

interface RaiseStep {
	label: string;
	to: number;
}

const within = (value: number, { max, min }: { max: number; min: number }) =>
	Math.min(max, Math.max(min, value));

/** A raise by a part of the pot counts the call into the pot first. */
export function raiseSteps(
	options: PokerOptions,
	high: number,
	pot: number
): RaiseStep[] {
	const part = (share: number) =>
		within(high + Math.floor((pot + options.call) * share), options);
	return [
		{ label: "Min", to: options.min },
		{ label: "Half pot", to: part(0.5) },
		{ label: "Pot", to: part(1) },
		{ label: "All in", to: options.max },
	];
}

/** The slider moves by `step`; its right end is always everything. */
export const slideTo = (
	value: number,
	{ max, min }: { max: number; min: number },
	step: number
): number => (value > max - step ? max : within(value, { max, min }));

/* ------------------------------ buying coins ------------------------------ */

export interface CoinRange {
	max: number;
	min: number;
}

/**
 * How many coins a player can bring to a table where `stack` coins of theirs
 * already are; null when they cannot. A balance that is not known does not
 * limit: the server has the last word.
 */
export function buyInRange(
	table: PokerTable,
	balance: number | null,
	stack = 0
): CoinRange | null {
	const limits = POKER_LIMITS[table];
	const min = Math.max(1, limits.min - stack);
	const max = Math.min(limits.max - stack, balance ?? Number.POSITIVE_INFINITY);
	return max >= min ? { max, min } : null;
}

/** The least, the middle and the most, each amount once. */
export const buyInSteps = ({ max, min }: CoinRange): number[] => [
	...new Set([min, Math.round((min + max) / 2), max]),
];

/** Coins can be added between two hands, and after folding. */
export const canTopUp = (seat: PokerSeat, { round, table }: PokerView) =>
	seat.stack < POKER_LIMITS[table].max && !(round.playing && isLive(seat));

/* ------------------------------ newer or older ---------------------------- */

/**
 * An answer that was on its way while the player made a move can be older than
 * what the page has. It never puts a card, a bet or a turn back.
 */
export function newerView(old: unknown, next: unknown): unknown {
	const before = old as PokerView | undefined;
	const after = next as PokerView;
	if (!before || before.table !== after.table) {
		return after;
	}
	const ahead =
		after.round.number - before.round.number ||
		after.round.step - before.round.step;
	return ahead < 0 ? { ...before, now: after.now } : after;
}
