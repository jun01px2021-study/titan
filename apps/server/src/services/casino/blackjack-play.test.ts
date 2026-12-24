// How a round of blackjack is played (#848): the deal, the moves, insurance, a
// missed turn, the dealer's hand and what every seat gets back.
import { describe, expect, test } from "bun:test";

import type { BlackjackPlay } from "@hype/contracts/blackjack-rules";

import {
	answerInsurance,
	deal,
	missTurn,
	type PlayState,
	playMove,
	seatBets,
	totalOf,
	turnOf,
} from "./blackjack-play";
import { stackDeck } from "./blackjack-test-deck";

/** Deal and make `plays` one after the other; every one must be allowed. */
function run(deck: string, bets: number[], plays: BlackjackPlay[] = []) {
	return plays.reduce(
		(state, play) => {
			const next = playMove(state, play, deck);
			if (!next) {
				throw new Error(`${play} is not allowed`);
			}
			return next;
		},
		deal(deck, bets)
	);
}

/** Coins put in and given back by the seat at `position`. */
function coinsOf(state: PlayState, position = 0): [number, number] {
	const seat = state.seats[position];
	if (!seat) {
		throw new Error("No such seat");
	}
	const bets = seatBets(seat, state.dealer);
	return [totalOf(bets, "coins"), totalOf(bets, "payout")];
}

describe("the deal", () => {
	test("goes around the table, and only one card of the dealer is in the state", () => {
		const deck = stackDeck({ dealer: "9s 7c", seats: ["2h 3h", "4h 5h"] });
		const state = deal(deck, [10, 20]);
		expect(state.seats.map(({ hands }) => hands[0]?.cards)).toEqual([
			["2h", "3h"],
			["4h", "5h"],
		]);
		expect(state.dealer).toEqual(["9s"]);
		expect(state.drawn).toBe(6);
		expect(state.phase).toBe("playing");
		expect(turnOf(state.seats)).toEqual({ hand: 0, position: 0 });
		expect(JSON.stringify(state)).not.toContain("7c");
	});

	test("a blackjack has no turn and is paid 3 to 2, rounded down", () => {
		const deck = stackDeck({ dealer: "9s 7c", seats: ["Ah Kh"] });
		const state = deal(deck, [15]);
		expect(state.phase).toBe("ended");
		// The dealer has nobody to play against and draws no card at 16.
		expect(state.dealer).toEqual(["9s", "7c"]);
		expect(coinsOf(state)).toEqual([15, 37]);
	});

	test("a ten up with an ace below ends the round before any move", () => {
		const deck = stackDeck({ dealer: "Ks Ac", seats: ["Th 9h", "Ah Kh"] });
		const state = deal(deck, [10, 10]);
		expect(state.phase).toBe("ended");
		expect(state.dealer).toEqual(["Ks", "Ac"]);
		expect(coinsOf(state, 0)).toEqual([10, 0]);
		expect(coinsOf(state, 1)).toEqual([10, 10]);
	});
});

describe("insurance", () => {
	const seats = ["Th 9h", "8h 8d"];

	test("is asked with an ace up; the dealer's blackjack pays it 2 to 1", () => {
		const deck = stackDeck({ dealer: "As Kc", seats });
		const asked = deal(deck, [10, 11]);
		expect(asked.phase).toBe("insurance");
		expect(asked.dealer).toEqual(["As"]);
		const one = answerInsurance(asked, 0, 5, deck);
		expect(one.phase).toBe("insurance");
		const both = answerInsurance(one, 1, 0, deck);
		expect(both.phase).toBe("ended");
		expect(both.dealer).toEqual(["As", "Kc"]);
		expect(coinsOf(both, 0)).toEqual([15, 15]);
		expect(coinsOf(both, 1)).toEqual([11, 0]);
	});

	test("is lost when the dealer has no blackjack, and the round goes on", () => {
		const deck = stackDeck({ dealer: "As 7c", seats: ["Th 9h"] });
		const state = answerInsurance(deal(deck, [10]), 0, 5, deck);
		expect(state.phase).toBe("playing");
		const ended = playMove(state, "stand", deck);
		expect(ended?.dealer).toEqual(["As", "7c"]);
		expect(ended && coinsOf(ended)).toEqual([15, 20]);
	});

	test("without an answer in time nobody is insured", () => {
		const deck = stackDeck({ dealer: "As Kc", seats });
		const state = missTurn(
			answerInsurance(deal(deck, [10, 10]), 1, 5, deck),
			deck
		);
		expect(state.phase).toBe("ended");
		expect(coinsOf(state, 0)).toEqual([10, 0]);
		expect(coinsOf(state, 1)).toEqual([15, 15]);
	});

	test("is not asked when no bet is large enough for half a coin", () => {
		const deck = stackDeck({ dealer: "As Kc", seats: ["Th 9h"] });
		expect(deal(deck, [1]).phase).toBe("ended");
	});

	test("a player blackjack with insurance gets even money", () => {
		const deck = stackDeck({ dealer: "As Kc", seats: ["Ah Qh"] });
		const state = answerInsurance(deal(deck, [10]), 0, 5, deck);
		expect(coinsOf(state)).toEqual([15, 25]);
	});
});

describe("moves", () => {
	test("hit takes the next card, and a bust ends the turn", () => {
		const deck = stackDeck({
			dealer: "9s 7c",
			draws: "2d Kd",
			seats: ["Th 4h"],
		});
		const hit = run(deck, [10], ["hit"]);
		expect(hit.seats[0]?.hands[0]?.cards).toEqual(["Th", "4h", "2d"]);
		expect(playMove(hit, "double", deck)).toBeNull();
		const bust = playMove(hit, "hit", deck) as PlayState;
		expect(bust.phase).toBe("ended");
		// Nobody is left to play against: the dealer keeps 16.
		expect(bust.dealer).toEqual(["9s", "7c"]);
		expect(coinsOf(bust)).toEqual([10, 0]);
	});

	test("21 ends the turn by itself", () => {
		const deck = stackDeck({ dealer: "Ts 7c", draws: "7d", seats: ["Th 4h"] });
		const state = run(deck, [10], ["hit"]);
		expect(state.phase).toBe("ended");
		expect(coinsOf(state)).toEqual([10, 20]);
	});

	test("double takes one card for twice the bet", () => {
		const deck = stackDeck({ dealer: "Ts 7c", draws: "9d", seats: ["6h 5h"] });
		const state = run(deck, [10], ["double"]);
		expect(state.phase).toBe("ended");
		expect(state.seats[0]?.hands[0]).toMatchObject({
			coins: 20,
			doubled: true,
		});
		expect(coinsOf(state)).toEqual([20, 40]);
	});

	test("split plays two hands, each with its own bet, double included", () => {
		const deck = stackDeck({
			dealer: "Ts 8c",
			draws: "3d Kd Td",
			seats: ["8h 8d"],
		});
		const split = run(deck, [10], ["split"]);
		expect(split.seats[0]?.hands.map(({ cards }) => cards)).toEqual([
			["8h", "3d"],
			["8d", "Kd"],
		]);
		expect(playMove(split, "split", deck)).toBeNull();
		const doubled = playMove(split, "double", deck) as PlayState;
		expect(turnOf(doubled.seats)).toEqual({ hand: 1, position: 0 });
		const ended = playMove(doubled, "stand", deck) as PlayState;
		expect(ended.phase).toBe("ended");
		// 21 doubled wins 40, 18 against 18 gives its 10 back.
		expect(coinsOf(ended)).toEqual([30, 50]);
	});

	test("two aces get one card each, and 21 there is no blackjack", () => {
		const deck = stackDeck({
			dealer: "Ts 7c",
			draws: "Kd 5d",
			seats: ["Ah Ad"],
		});
		const state = run(deck, [10], ["split"]);
		expect(state.phase).toBe("ended");
		expect(coinsOf(state)).toEqual([20, 20]);
	});

	test("two cards of a different worth cannot be split", () => {
		const deck = stackDeck({ dealer: "Ts 7c", seats: ["8h 9h"] });
		expect(playMove(deal(deck, [10]), "split", deck)).toBeNull();
	});
});

describe("the dealer", () => {
	test("draws to 17 and stands on a soft one", () => {
		const hard = stackDeck({
			dealer: "6s 5c",
			draws: "2d 4d",
			seats: ["Th 9h"],
		});
		expect(run(hard, [10], ["stand"]).dealer).toEqual(["6s", "5c", "2d", "4d"]);
		const soft = stackDeck({ dealer: "6s Ac", draws: "2d", seats: ["Th 9h"] });
		expect(run(soft, [10], ["stand"]).dealer).toEqual(["6s", "Ac"]);
	});

	test("over 21, every hand that is left wins", () => {
		const deck = stackDeck({
			dealer: "6s Tc",
			draws: "Td Kd",
			seats: ["Th 6h", "Tc 2h"],
		});
		const state = run(deck, [10, 10], ["hit", "stand"]);
		expect(coinsOf(state, 0)).toEqual([10, 0]);
		expect(coinsOf(state, 1)).toEqual([10, 20]);
	});
});

describe("a missed turn", () => {
	test("stands with every hand of that seat and gives the turn on", () => {
		const deck = stackDeck({
			dealer: "Ts 7c",
			draws: "2d 3d",
			seats: ["8h 8d", "Th 9h"],
		});
		const split = run(deck, [10, 10], ["split"]);
		const missed = missTurn(split, deck);
		expect(missed.phase).toBe("playing");
		expect(turnOf(missed.seats)).toEqual({ hand: 0, position: 1 });
		expect(missed.seats[0]?.hands.every(({ done }) => done)).toBe(true);
		const ended = missTurn(missed, deck);
		expect(ended.phase).toBe("ended");
		expect(coinsOf(ended, 1)).toEqual([10, 20]);
	});
});
