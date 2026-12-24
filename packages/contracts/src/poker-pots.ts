// The pots of a poker hand (#848): the uncalled bet, the main pot and the side
// pots, who shows and who wins. Read by the server, which pays by it, and by
// the page. What the pots hold is what the winners get: the house takes
// nothing.
import { compareRanks, type PokerRank, rankHand } from "./poker-ranks";
import type { PokerHand, PokerSeatState } from "./poker-rules";

type PotSeat = Pick<PokerSeatState, "coins" | "folded" | "place">;

/** What the biggest bet has over the second: nobody called it. */
export function uncalledBet(
	seats: readonly PotSeat[]
): { coins: number; place: number } | null {
	const live = seats.filter((seat) => !seat.folded);
	const [first] = [...live].sort((a, b) => b.coins - a.coins);
	if (!first) {
		return null;
	}
	const others = seats.filter((seat) => seat !== first);
	const coins = first.coins - Math.max(0, ...others.map((seat) => seat.coins));
	return coins > 0 ? { coins, place: first.place } : null;
}

export interface PokerPot {
	coins: number;
	/** Who can win it, in the order of the seats. */
	places: number[];
}

/**
 * The main pot and the side pots: a player can win from each other player at
 * most what they put in themselves. Folded coins stay in the pots.
 */
export function potsOf(seats: readonly PotSeat[]): PokerPot[] {
	const live = seats.filter((seat) => !seat.folded);
	const levels = [...new Set(live.map((seat) => seat.coins))].sort(
		(a, b) => a - b
	);
	return levels
		.map((level, i) => {
			const from = levels[i - 1] ?? 0;
			// A folded player can have put in more than anybody who is left.
			const to = i === levels.length - 1 ? Number.POSITIVE_INFINITY : level;
			return {
				coins: seats.reduce(
					(sum, seat) => sum + Math.max(0, Math.min(seat.coins, to) - from),
					0
				),
				places: live
					.filter((seat) => seat.coins >= level)
					.map((seat) => seat.place),
			};
		})
		.filter((pot) => pot.coins > 0);
}

/** The best hands of `places`; more than one share the pot. */
function winnersOf(
	places: readonly number[],
	ranks: ReadonlyMap<number, PokerRank>
): number[] {
	let best: number[] = [];
	for (const place of places) {
		const [leader = place] = best;
		const mine = ranks.get(place) ?? { score: [] };
		const theirs = ranks.get(leader) ?? { score: [] };
		const order = compareRanks(mine, theirs);
		if (order > 0) {
			best = [place];
		} else if (order === 0) {
			best = [...best, place];
		}
	}
	return best;
}

export interface PokerResult {
	/** What each seat gets from the pots, by place. */
	payouts: Map<number, number>;
	/** With the uncalled bet back in the stack, and the payouts on it. */
	seats: PokerSeatState[];
	/** Places in the order they show their cards; empty when all folded. */
	shown: number[];
}

/** Who shows first: the last to bet on the river, else left of the button. */
function showOrder({ aggressor, over, seats }: PokerHand): number[] {
	if (over !== "showdown") {
		return [];
	}
	const live = seats.filter((seat) => !seat.folded).map((seat) => seat.place);
	const at = aggressor === null ? 0 : Math.max(0, live.indexOf(aggressor));
	return [...live.slice(at), ...live.slice(0, at)];
}

/**
 * Pay a hand that is over. `cardsOf` gives the two cards of a seat; it is
 * asked at a showdown only. The odd coin of a shared pot goes to the first
 * winner left of the button.
 */
export function finishHand(
	hand: PokerHand,
	board: readonly string[],
	cardsOf: (place: number) => readonly string[]
): PokerResult {
	const back = uncalledBet(hand.seats);
	const seats = hand.seats.map((seat) =>
		seat.place === back?.place
			? {
					...seat,
					coins: seat.coins - back.coins,
					stack: seat.stack + back.coins,
				}
			: seat
	);
	const shown = showOrder(hand);
	const ranks = new Map<number, PokerRank>();
	for (const place of shown) {
		const rank = rankHand([...cardsOf(place), ...board]);
		if (rank) {
			ranks.set(place, rank);
		}
	}
	const payouts = new Map<number, number>();
	for (const pot of potsOf(seats)) {
		const winners = winnersOf(pot.places, ranks);
		const share = Math.floor(pot.coins / winners.length);
		for (const [i, place] of winners.entries()) {
			const odd = i < pot.coins - share * winners.length ? 1 : 0;
			payouts.set(place, (payouts.get(place) ?? 0) + share + odd);
		}
	}
	return {
		payouts,
		seats: seats.map((seat) => ({
			...seat,
			stack: seat.stack + (payouts.get(seat.place) ?? 0),
		})),
		shown,
	};
}
