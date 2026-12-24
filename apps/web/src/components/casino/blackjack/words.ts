// What the blackjack table says, on the page and to a screen reader (#848).
// Free of React, so words.test.ts can read every sentence.
import type {
	BlackjackEnded,
	BlackjackHand,
	BlackjackSeat,
	BlackjackView,
} from "@hype/contracts/blackjack";
import {
	BLACKJACK_TABLE_NAMES,
	type BlackjackResult,
	type BlackjackTable,
	cardName,
	handLabel,
	handValue,
} from "@hype/contracts/blackjack-rules";

import { askedOf } from "./table-state";

/** How a hand ended; null where its cards say it already (blackjack, bust). */
export function resultWords(result: BlackjackResult | null): string | null {
	switch (result) {
		case "lose":
			return "Lost";
		case "push":
			return "Push";
		case "win":
			return "Won";
		default:
			return null;
	}
}

/** "Scrap round 12". */
export const roundName = (table: BlackjackTable, number: number): string =>
	`${BLACKJACK_TABLE_NAMES[table]} round ${number}`;

const nameOf = (seat: BlackjackSeat | undefined): string =>
	seat?.user?.name || "Another player";

/** "Soft 17", or "18 and Bust, 24" after a split. */
export const handsWords = (hands: readonly BlackjackHand[]): string =>
	hands.map(({ cards }) => handLabel(cards, hands.length > 1)).join(" and ");

/** "17", or what the one open card is worth: "Shows 10", "Shows an ace". */
export function dealerWords(cards: readonly string[]): string {
	const [first, second] = cards;
	if (!first) {
		return "";
	}
	if (second) {
		return handLabel(cards);
	}
	const { soft, total } = handValue(cards);
	return soft ? "Shows an ace" : `Shows ${total}`;
}

/* -------------------------------- the clock ------------------------------- */

/** The line under the dealer. `left`: seconds, null while no clock runs. */
export function statusWords(view: BlackjackView, left: number | null): string {
	const { mine, round } = view;
	const seconds = left === null || left === 0 ? null : `${left} s`;
	if (round.phase === "betting") {
		if (left === null) {
			return "The first bet starts the clock";
		}
		return seconds ? `Cards in ${seconds}` : "No more bets";
	}
	if (round.phase === "insurance") {
		return seconds
			? `The dealer shows an ace. Insurance closes in ${seconds}`
			: "Insurance is closed";
	}
	if (!round.turn) {
		return "The dealer plays";
	}
	const { position } = round.turn;
	const who =
		position === mine ? "Your turn" : `${nameOf(round.seats[position])} plays`;
	return seconds ? `${who}, ${seconds}` : `${who}, time is up`;
}

/** What the bar says while the viewer has nothing to decide. */
export function waitWords({ mine, round }: BlackjackView): string {
	const seat = mine === null ? undefined : round.seats[mine];
	if (!seat) {
		return "You can bet when this round is over.";
	}
	if (round.phase === "insurance") {
		return "Waiting for the other players.";
	}
	return seat.hands.every(({ done }) => done)
		? "Your cards are played. Waiting for the others."
		: "Your turn comes soon.";
}

/* ------------------------------ screen readers ---------------------------- */

const spoken = (cards: readonly string[]): string =>
	cards.map(cardName).join(", ");

/** What the round gave a seat, in one sentence. */
export function endWords({ coins, payout }: BlackjackSeat): string {
	if (payout === 0) {
		return "No win this round.";
	}
	return payout > coins
		? `Your cards paid ${payout} lucky coins.`
		: `You got ${payout} lucky coins back.`;
}

function endNews({ dealer, seats }: BlackjackEnded, mine: number | null) {
	const seat = mine === null ? undefined : seats[mine];
	const parts = [`The dealer has ${handLabel(dealer)}.`];
	if (seat) {
		parts.push(`You have ${handsWords(seat.hands)}.`, endWords(seat));
	}
	return parts.join(" ");
}

/** The viewer's hand that is played now, and the open card. */
function ownTurnNews({ mine, round }: BlackjackView): string {
	const seat = mine === null ? undefined : round.seats[mine];
	const hand = seat?.hands[round.turn?.hand ?? 0];
	if (!(seat && hand)) {
		return "";
	}
	const split = seat.hands.length > 1;
	const which = split ? `, hand ${(round.turn?.hand ?? 0) + 1}` : "";
	const { cards } = hand;
	return `Your turn${which}. You have ${spoken(cards)}: ${handLabel(cards, split)}. The dealer shows ${spoken(round.dealer)}.`;
}

/**
 * What changed between two answers, for a screen reader; "" when nothing did.
 * Only cards that lie open are in an answer, so only those are said.
 */
export function tableNews(before: BlackjackView, after: BlackjackView): string {
	const { last, mine, round } = after;
	if (last && last.number !== before.last?.number) {
		return endNews(last, after.mineLast);
	}
	const same =
		round.number === before.round.number && round.step === before.round.step;
	const asked = askedOf(after);
	if (same || round.phase === "betting") {
		return "";
	}
	if (asked === "insurance") {
		return "The dealer shows an ace. Do you want insurance?";
	}
	if (asked === "move") {
		return ownTurnNews(after);
	}
	const parts: string[] = [];
	const seat = mine === null ? undefined : round.seats[mine];
	if (seat && askedOf(before) === "move") {
		parts.push(`You have ${handsWords(seat.hands)}.`);
	}
	const turn = round.turn?.position;
	if (turn !== undefined && turn !== before.round.turn?.position) {
		const player = round.seats[turn];
		parts.push(
			`${nameOf(player)} plays with ${handsWords(player?.hands ?? [])}.`
		);
	}
	return parts.join(" ");
}
