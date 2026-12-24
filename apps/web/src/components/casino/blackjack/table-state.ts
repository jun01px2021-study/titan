// What the blackjack page works out from an answer of the server (#848): the
// cards to show, what the viewer is asked and what fits on the slip. Free of
// React (table-state.test.ts).
import type {
	BlackjackRound,
	BlackjackSeat,
	BlackjackVerification,
	BlackjackView,
} from "@hype/contracts/blackjack";
import {
	BLACKJACK_SEATS,
	type BlackjackTable,
	blackjackLimitError,
	insuranceCost,
} from "@hype/contracts/blackjack-rules";

/** The chips of each table, the smallest first. A tap adds one to the bet. */
export const BLACKJACK_CHIPS: Record<BlackjackTable, readonly number[]> = {
	reclaimed: [10, 50, 100, 250],
	refined: [100, 500, 1000, 2500],
	scrap: [1, 5, 10, 25],
};

/* ------------------------------ what to show ------------------------------ */

export interface ShownRound {
	dealer: readonly string[];
	/** The viewer's seat. */
	mine: number | null;
	number: number;
	/** Every card is open and the bets are paid. */
	over: boolean;
	seats: readonly BlackjackSeat[];
	turn: BlackjackRound["turn"];
}

/**
 * The cards on the table: those of the open round once they are dealt, and
 * until then the round before it, as long as `held` is true or nobody has bet.
 */
export function shownRound(view: BlackjackView, held: boolean): ShownRound {
	const { last, mine, mineLast, round } = view;
	const waiting = round.phase === "betting";
	if (last && waiting && (held || round.seats.length === 0)) {
		const { dealer, number, seats } = last;
		return { dealer, mine: mineLast, number, over: true, seats, turn: null };
	}
	const { dealer, number, seats, turn } = round;
	return { dealer, mine, number, over: false, seats, turn };
}

/* --------------------------------- the bet -------------------------------- */

/** Why `add` more coins cannot go on the slip, or null. */
export function betError({
	add,
	balance,
	placed,
	slip,
	table,
}: {
	add: number;
	/** Null while it is not known, and for a visitor. */
	balance: number | null;
	/** What the server already holds for this round. */
	placed: number;
	slip: number;
	table: BlackjackTable;
}): string | null {
	const limit = blackjackLimitError(table, placed + slip + add);
	if (limit) {
		return limit;
	}
	if (balance !== null && slip + add > balance) {
		return "You do not have enough lucky coins for that.";
	}
	return null;
}

/** The bet before the deal of an earlier round, without its double. */
export function lastBet(seat: BlackjackSeat | null): number | null {
	const [hand] = seat?.hands ?? [];
	if (!hand) {
		return null;
	}
	return hand.doubled ? hand.coins / 2 : hand.coins;
}

export const isTableFull = ({ mine, round }: BlackjackView): boolean =>
	mine === null && round.seats.length >= BLACKJACK_SEATS;

/* ------------------------------ what is asked ----------------------------- */

/** What the viewer can do in the open round now. */
export type Asked = "bet" | "insurance" | "move" | "wait";

export function askedOf({ mine, round }: BlackjackView): Asked {
	if (round.phase === "betting") {
		return "bet";
	}
	const seat = mine === null ? undefined : round.seats[mine];
	if (round.phase === "insurance") {
		return seat && insuranceOffer(seat) > 0 ? "insurance" : "wait";
	}
	return seat && round.turn?.position === mine ? "move" : "wait";
}

/** What insurance costs this seat; 0 when it is not asked or has answered. */
export const insuranceOffer = (seat: BlackjackSeat): number =>
	seat.insurance === null ? insuranceCost(seat.hands[0]?.coins ?? 0) : 0;

/* ------------------------------ newer or older ---------------------------- */

const coinsIn = ({ round }: BlackjackView): number =>
	round.seats.reduce((sum, { coins }) => sum + coins, 0);

/**
 * An answer that was on its way while the player bet or made a move can be
 * older than what the page has. It never puts a card, a turn or a bet back.
 */
export function newerView(old: unknown, next: unknown): unknown {
	const before = old as BlackjackView | undefined;
	const after = next as BlackjackView;
	if (!before || before.table !== after.table) {
		return after;
	}
	const ahead =
		after.round.number - before.round.number ||
		after.round.step - before.round.step ||
		coinsIn(after) - coinsIn(before);
	return ahead < 0 ? { ...before, now: after.now } : after;
}

/* ---------------------------- the fairness page --------------------------- */

/** The hands of a round that is over, named: "Seat 2", "Seat 2, hand 1". */
export const handsBySeat = (
	seats: BlackjackVerification["hands"]
): { cards: readonly string[]; name: string; split: boolean }[] =>
	seats.flatMap((hands, seat) =>
		hands.map((cards, at) => {
			const split = hands.length > 1;
			const name = `Seat ${seat + 1}`;
			return { cards, name: split ? `${name}, hand ${at + 1}` : name, split };
		})
	);

/** How much of the text of the deck was dealt: two letters for each card. */
export const dealtLetters = (
	dealer: BlackjackVerification["dealer"],
	seats: BlackjackVerification["hands"]
): number => 2 * [dealer, ...seats.flat()].flat().length;
