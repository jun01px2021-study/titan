// The poker rules (#848): the limits, the button and the blinds, the betting
// rounds, the smallest raise and what an all in opens. Pots and showdowns are
// in poker-pots.test.ts.
import { describe, expect, test } from "bun:test";

import {
	buyInError,
	chairsOn,
	foldSeat,
	missTurn,
	nextPlaces,
	optionsOf,
	POKER_LIMITS,
	POKER_TABLES,
	type PokerHand,
	type PokerPlay,
	playMove,
	startHand,
} from "./poker-rules";

const BLINDS = { big: 10, small: 5 };

/** A hand at places 0, 1, 2, ... with these stacks; place 0 has the button. */
function deal(stacks: number[], owes: number[] = []): PokerHand {
	const places = stacks.map((_, place) => place);
	return startHand(
		stacks.map((stack, place) => ({
			owes: owes.includes(place),
			place,
			stack,
		})),
		nextPlaces(places, null),
		BLINDS
	);
}

/** Play moves in turn: "fold", "check", "call" or the bet to raise to. */
function play(hand: PokerHand, ...moves: (PokerPlay | number)[]): PokerHand {
	return moves.reduce((now, move) => {
		const next =
			typeof move === "number"
				? playMove(now, "raise", move)
				: playMove(now, move);
		if (!next) {
			throw new Error(`Not allowed for ${now.turn}: ${move}`);
		}
		return next;
	}, hand);
}

const seat = (hand: PokerHand, place: number) => {
	const found = hand.seats.find((one) => one.place === place);
	if (!found) {
		throw new Error(`Nobody at ${place}`);
	}
	return found;
};
const total = (hand: PokerHand) =>
	hand.seats.reduce((sum, { coins, stack }) => sum + coins + stack, 0);

describe("the tables", () => {
	test("have blinds and a buy-in of 20 to 100 big blinds", () => {
		for (const table of POKER_TABLES) {
			const { big, max, min, small } = POKER_LIMITS[table];
			expect(small * 2).toBe(big);
			expect(min).toBe(big * 20);
			expect(max).toBe(big * 100);
		}
	});

	test("say why a buy-in is refused", () => {
		expect(buyInError("scrap", 40)).toBeNull();
		expect(buyInError("scrap", 200)).toBeNull();
		expect(buyInError("scrap", 39)).toContain("at least 40");
		expect(buyInError("refined", 5001)).toContain("at most 5,000");
	});
});

describe("the button and the blinds", () => {
	test("chairs are counted clockwise, a full lap to itself", () => {
		expect(chairsOn(1, 3)).toBe(2);
		expect(chairsOn(5, 0)).toBe(1);
		expect(chairsOn(2, 2)).toBe(6);
	});

	test("two players: the button pays the small blind and acts first", () => {
		const places = nextPlaces([2, 5], null);
		expect(places).toEqual({ big: 5, button: 2, small: 2 });
		expect(nextPlaces([2, 5], places)).toEqual({ big: 2, button: 5, small: 5 });
		const hand = deal([100, 100]);
		expect(hand.turn).toBe(0);
		expect(seat(hand, 0).bet).toBe(5);
		expect(seat(hand, 1).bet).toBe(10);
		// After the flop the other one is first.
		expect(play(hand, "call", "check").turn).toBe(1);
	});

	test("go one player on every hand, and around the table", () => {
		const seats = [0, 2, 3, 5];
		let places = nextPlaces(seats, null);
		expect(places).toEqual({ big: 3, button: 0, small: 2 });
		const bigs: number[] = [];
		for (let i = 0; i < 4; i += 1) {
			places = nextPlaces(seats, places);
			bigs.push(places.big);
		}
		expect(bigs).toEqual([5, 0, 2, 3]);
		expect(places).toEqual({ big: 3, button: 0, small: 2 });
	});

	test("nobody skips or repeats the big blind when a player leaves", () => {
		const last = { big: 2, button: 0, small: 1 };
		// The big blind left: no small blind is paid, the button is as it was
		// going to be.
		expect(nextPlaces([0, 1, 3], last)).toEqual({
			big: 3,
			button: 1,
			small: 2,
		});
		// The small blind left: the button is on the empty chair.
		expect(nextPlaces([0, 2, 3], last)).toEqual({
			big: 3,
			button: 1,
			small: 2,
		});
		// Down to two: the one who paid it last does not pay it again.
		expect(nextPlaces([0, 2], last)).toEqual({ big: 0, button: 2, small: 2 });
		expect(nextPlaces([1, 2], last)).toEqual({ big: 1, button: 2, small: 2 });
	});

	test("a third player joins two", () => {
		const last = { big: 4, button: 1, small: 1 };
		for (const joined of [0, 2, 5]) {
			const seats = [1, 4, joined].sort((a, b) => a - b);
			const { big, button, small } = nextPlaces(seats, last);
			expect(small).toBe(4);
			expect(new Set([big, button, small]).size).toBe(3);
			expect(chairsOn(button, small)).toBeLessThan(chairsOn(button, big));
		}
	});

	test("whoever comes in between the blinds pays a big blind", () => {
		const hand = deal([100, 100, 100, 100], [3]);
		expect(seat(hand, 3).bet).toBe(10);
		expect(hand.turn).toBe(3);
		// It counts as a bet: they may check when nobody raises.
		expect(optionsOf(hand, 3)).toEqual({ call: 0, max: 100, min: 20 });
	});

	test("a short stack pays what it has, others still call the blind", () => {
		const hand = deal([100, 100, 3]);
		expect(seat(hand, 2)).toMatchObject({ bet: 3, stack: 0 });
		expect(optionsOf(hand, 0)?.call).toBe(10);
	});

	test("two blinds that are all in go straight to the showdown", () => {
		expect(deal([5, 100])).toMatchObject({ board: 5, over: "showdown" });
		expect(deal([100, 4])).toMatchObject({ board: 5, over: "showdown" });
		// The small blind has 5 in against 7 and decides about 2 more, not 5.
		expect(optionsOf(deal([100, 7]), 0)).toEqual({ call: 2, max: 100, min: 0 });
	});
});

describe("the betting rounds", () => {
	test("the big blind acts last before the flop and may raise", () => {
		const hand = play(deal([100, 100, 100]), "call", "call");
		expect(hand.board).toBe(0);
		expect(hand.turn).toBe(2);
		expect(optionsOf(hand, 2)).toEqual({ call: 0, max: 100, min: 20 });
		expect(play(hand, "check")).toMatchObject({ board: 3, high: 0, turn: 1 });
	});

	test("flop, turn, river and showdown when everybody checks", () => {
		let hand = play(deal([100, 100, 100]), "call", "call", "check");
		for (const board of [3, 4, 5]) {
			expect(hand).toMatchObject({ board, over: null, turn: 1 });
			hand = play(hand, "check", "check", "check");
		}
		expect(hand).toMatchObject({ board: 5, over: "showdown", turn: null });
		expect(total(hand)).toBe(300);
	});

	test("a raise asks everybody again", () => {
		const hand = play(deal([100, 100, 100]), 30, "call");
		expect(hand.turn).toBe(2);
		const raised = play(hand, 60);
		expect(raised.turn).toBe(0);
		expect(play(raised, "call").turn).toBe(1);
		expect(play(raised, "call", "call").board).toBe(3);
	});

	test("when all others fold the hand is over", () => {
		const hand = play(deal([100, 100, 100]), "fold", "fold");
		expect(hand).toMatchObject({ board: 0, over: "folds", turn: null });
	});

	test("all in on both sides deals the rest of the board", () => {
		const hand = play(deal([100, 60]), 100, "call");
		expect(hand).toMatchObject({ board: 5, over: "showdown" });
	});

	test("one player with coins against an all in has nothing to decide", () => {
		const hand = play(deal([100, 100, 40]), "call", "call", 40);
		const called = play(hand, "call", "fold");
		expect(called).toMatchObject({ board: 5, over: "showdown" });
	});
});

describe("bets and raises", () => {
	test("the least bet is a big blind, the least raise the last one", () => {
		const flop = play(deal([500, 500]), "call", "check");
		expect(optionsOf(flop, 1)).toEqual({ call: 0, max: 490, min: 10 });
		expect(playMove(flop, "raise", 9)).toBeNull();
		const bet = play(flop, 40);
		expect(optionsOf(bet, 0)).toEqual({ call: 40, max: 490, min: 80 });
		const raised = play(bet, 200);
		// 160 more than the bet: the next one is 160 more again.
		expect(optionsOf(raised, 1)?.min).toBe(360);
	});

	test("refuse what the rules do not allow", () => {
		const hand = deal([100, 100, 100]);
		expect(playMove(hand, "check")).toBeNull();
		for (const to of [0, -10, 10, 19, 101, 20.5, Number.NaN]) {
			expect(playMove(hand, "raise", to)).toBeNull();
		}
		const checked = play(hand, "call", "call");
		expect(playMove(checked, "call")).toBeNull();
		expect(optionsOf(hand, 1)).toBeNull();
		expect(playMove(play(hand, "fold", "fold"), "check")).toBeNull();
	});

	test("an all in below a full raise does not open the betting again", () => {
		// 0 raises to 40 (30 more), 1 calls, 2 goes all in for 55.
		const hand = play(deal([200, 200, 55]), 40, "call", 55);
		expect(hand).toMatchObject({ high: 55, raise: 30, turn: 0 });
		expect(optionsOf(hand, 0)).toEqual({ call: 15, max: 200, min: 0 });
		expect(playMove(hand, "raise", 100)).toBeNull();
		const next = play(hand, "call");
		expect(optionsOf(next, 1)).toEqual({ call: 15, max: 200, min: 0 });
	});

	test("who did not act yet may still raise over a short all in", () => {
		// 3 raises to 30, 0 is all in for 40, 1 did not act.
		const hand = play(deal([40, 200, 200, 200]), 30, 40);
		expect(hand.turn).toBe(1);
		expect(optionsOf(hand, 1)).toEqual({ call: 35, max: 200, min: 60 });
	});

	test("two short all ins that make a full raise open it", () => {
		// 3 raises to 30 (20 more); 40 and 55 are 25 more together.
		const short = play(deal([40, 55, 200, 200]), 30, 40, 55);
		const hand = play(short, "call");
		expect(hand.turn).toBe(3);
		expect(optionsOf(hand, 3)).toEqual({ call: 25, max: 200, min: 75 });
		// When 2 folds, only all in players are left to raise against.
		const alone = play(short, "fold");
		expect(alone.turn).toBe(3);
		expect(optionsOf(alone, 3)).toEqual({ call: 25, max: 200, min: 0 });
	});

	test("nobody raises when all others are all in", () => {
		const hand = play(deal([200, 60]), 60);
		expect(optionsOf(hand, 1)).toEqual({ call: 50, max: 60, min: 0 });
	});
});

describe("missed turns and players who leave", () => {
	test("a missed turn checks when that is free and folds when not", () => {
		const hand = deal([100, 100]);
		expect(seat(missTurn(hand), 0).folded).toBe(true);
		const free = play(hand, "call");
		expect(missTurn(free)).toMatchObject({ board: 3, turn: 1 });
		expect(seat(missTurn(free), 1).folded).toBe(false);
	});

	test("a fold out of turn keeps the turn where it is", () => {
		const hand = foldSeat(deal([100, 100, 100]), 2);
		expect(hand).toMatchObject({ over: null, turn: 0 });
		expect(seat(hand, 2)).toMatchObject({ coins: 10, folded: true, stack: 90 });
		expect(play(hand, "call", "call").board).toBe(3);
	});

	test("a fold out of turn can decide the hand", () => {
		expect(foldSeat(deal([100, 100]), 1)).toMatchObject({
			over: "folds",
			turn: null,
		});
		// 0 bet and leaves; 1 has nothing to match any more but an all in of 30.
		const hand = play(deal([200, 200, 30]), 60, "call", "call");
		expect(hand).toMatchObject({ board: 3, over: null });
		expect(foldSeat(hand, 0)).toMatchObject({ board: 5, over: "showdown" });
	});

	test("coins never appear or vanish", () => {
		let hand = deal([90, 200, 35, 400]);
		const before = total(hand);
		for (const move of [60, 90, "call", "call", "fold"] as const) {
			hand = play(hand, move);
			expect(total(hand)).toBe(before);
		}
		expect(total(foldSeat(hand, 1))).toBe(before);
	});
});
