// The pots of a poker hand (#848): the bet nobody called, side pots, shared
// pots and the odd coin, who shows first, and random hands that must never
// make or lose a coin.
import { describe, expect, test } from "bun:test";

import { finishHand, potsOf, uncalledBet } from "./poker-pots";
import {
	missTurn,
	nextPlaces,
	optionsOf,
	type PokerHand,
	type PokerSeatState,
	playMove,
	startHand,
} from "./poker-rules";

const cards = (text: string) => text.split(" ").filter(Boolean);
const put = (place: number, coins: number, folded = false) => ({
	coins,
	folded,
	place,
});

/** A hand at its showdown, with what every seat put in. */
function showdown(
	seats: { coins: number; folded?: boolean; place: number }[],
	aggressor: number | null = null
): PokerHand {
	return {
		aggressor,
		big: 10,
		board: 5,
		high: 0,
		over: "showdown",
		raise: 10,
		seats: seats.map(
			({ coins, folded = false, place }): PokerSeatState => ({
				acted: true,
				bet: 0,
				coins,
				folded,
				place,
				stack: 0,
			})
		),
		turn: null,
	};
}

const BOARD = cards("2h 7d 9c Js Kd");

function finish(
	hand: PokerHand,
	holes: Record<number, string>,
	board = BOARD
): { payouts: Record<number, number>; shown: number[] } {
	const { payouts, shown } = finishHand(hand, board, (place) =>
		cards(holes[place] ?? "")
	);
	return { payouts: Object.fromEntries(payouts), shown };
}

describe("the bet nobody called", () => {
	test("goes back", () => {
		expect(uncalledBet([put(0, 100), put(1, 60)])).toEqual({
			coins: 40,
			place: 0,
		});
		expect(uncalledBet([put(0, 60), put(1, 60)])).toBeNull();
		// Called by somebody who folded later.
		expect(
			uncalledBet([put(0, 100), put(1, 100, true), put(2, 60)])
		).toBeNull();
		expect(uncalledBet([put(0, 10), put(1, 100, true)])).toBeNull();
	});

	test("is neither in the pot nor in the coins of the seat", () => {
		const result = finishHand(
			{ ...showdown([put(0, 100), put(1, 60, true)]), over: "folds" },
			[],
			() => {
				throw new Error("No card is read when all others folded");
			}
		);
		expect(result.seats[0]).toMatchObject({ coins: 60, stack: 160 });
		expect(result.payouts).toEqual(new Map([[0, 120]]));
		expect(result.shown).toEqual([]);
	});
});

describe("side pots", () => {
	test("one for every all in, folded coins included", () => {
		expect(
			potsOf([put(0, 20), put(1, 50), put(2, 50), put(3, 30, true)])
		).toEqual([
			{ coins: 80, places: [0, 1, 2] },
			{ coins: 70, places: [1, 2] },
		]);
	});

	test("what a folded player put in on top goes to the last pot", () => {
		expect(potsOf([put(0, 100, true), put(1, 50), put(2, 30)])).toEqual([
			{ coins: 90, places: [1, 2] },
			{ coins: 90, places: [1] },
		]);
		expect(potsOf([put(0, 10, true), put(1, 0)])).toEqual([
			{ coins: 10, places: [1] },
		]);
	});

	test("the best hand wins only what it put in from each", () => {
		const hand = showdown([put(0, 20), put(1, 50), put(2, 50)]);
		const holes = { 0: "Ks Kh", 1: "Js Jh", 2: "3c 4c" };
		expect(finish(hand, holes).payouts).toEqual({ 0: 60, 1: 60 });
	});

	test("three all ins, each pot to another player", () => {
		const hand = showdown([put(0, 10), put(1, 30), put(2, 70), put(3, 70)]);
		const holes = { 0: "Ks Kh", 1: "Jc Jh", 2: "9s 9h", 3: "3c 4c" };
		expect(finish(hand, holes).payouts).toEqual({ 0: 40, 1: 60, 2: 80 });
	});
});

describe("shared pots", () => {
	test("the odd coin goes to the first winner left of the button", () => {
		const hand = showdown([put(4, 25), put(1, 25), put(2, 25)]);
		// The same pair and the same kickers.
		const holes = { 1: "Kc Ad", 2: "3c 4c", 4: "Kh Ac" };
		expect(finish(hand, holes).payouts).toEqual({ 1: 37, 4: 38 });
	});

	test("the board plays: everybody gets a part", () => {
		const board = cards("Ah Kd Qc Js Th");
		const hand = showdown([
			put(1, 11),
			put(2, 11),
			put(0, 11),
			put(3, 2, true),
		]);
		const holes = { 0: "2c 3c", 1: "4c 5c", 2: "9c 9d" };
		expect(finish(hand, holes, board).payouts).toEqual({ 0: 11, 1: 12, 2: 12 });
	});
});

describe("the showdown", () => {
	const seats = [put(1, 50), put(2, 50, true), put(4, 50), put(0, 50)];
	const holes = { 0: "3c 4c", 1: "Ks Kh", 4: "Js Jh" };

	test("the last to bet on the river shows first, then clockwise", () => {
		expect(finish(showdown(seats, 4), holes).shown).toEqual([4, 0, 1]);
	});

	test("without a bet the first left of the button does", () => {
		expect(finish(showdown(seats), holes).shown).toEqual([1, 4, 0]);
	});

	test("a folded hand is not shown and wins nothing", () => {
		const read: number[] = [];
		finishHand(showdown(seats), BOARD, (place) => {
			read.push(place);
			return cards(holes[place as keyof typeof holes]);
		});
		expect(read).not.toContain(2);
	});
});

/** The same "random" numbers in every run (a linear congruential generator). */
function dice(seed: number) {
	let state = seed;
	return (below: number) => {
		state = (state * 16_807) % 2_147_483_647;
		return state % below;
	};
}

const DECK = [..."23456789TJQKA"].flatMap((rank) =>
	[..."shdc"].map((suit) => rank + suit)
);

describe("500 random hands", () => {
	test("end, and pay out exactly what was put in", () => {
		const roll = dice(848);
		for (let round = 0; round < 500; round += 1) {
			const places = [0, 1, 2, 3, 4, 5].slice(0, 2 + roll(5));
			const stacks = places.map((place) => ({
				owes: false,
				place,
				stack: 1 + roll(roll(2) ? 15 : 300),
			}));
			const before = stacks.reduce((all, { stack }) => all + stack, 0);
			let hand = startHand(stacks, nextPlaces(places, null), {
				big: 2,
				small: 1,
			});
			while (hand.turn !== null) {
				const options = optionsOf(hand, hand.turn);
				const raise = options && options.min > 0 && roll(3) === 0;
				const next = raise
					? playMove(
							hand,
							"raise",
							options.min + roll(options.max - options.min + 1)
						)
					: playMove(hand, options?.call ? "call" : "check");
				hand = roll(6) === 0 || !next ? missTurn(hand) : next;
			}
			const deck = DECK.map((card) => ({ card, key: roll(1_000_000) }))
				.sort((a, b) => a.key - b.key)
				.map(({ card }) => card);
			const { payouts, seats } = finishHand(hand, deck.slice(12, 17), (place) =>
				deck.slice(place * 2, place * 2 + 2)
			);
			const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
			expect(sum(seats.map(({ stack }) => stack))).toBe(before);
			expect(sum([...payouts.values()])).toBe(
				sum(seats.map(({ coins }) => coins))
			);
			expect(seats.every(({ stack }) => stack >= 0)).toBe(true);
		}
	});
});
