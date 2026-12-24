/// <reference types="bun" />
import { describe, expect, test } from "bun:test";
import type { PokerView } from "@hype/contracts/poker";

import {
	blindOf,
	buyInRange,
	buyInSteps,
	canTopUp,
	newerView,
	ownOptions,
	potsAt,
	raiseSteps,
	shownTable,
	slideTo,
	slotOf,
	winnersOf,
	winningCards,
} from "./table-state";
import { endedOf, handOf, seatOf, viewOf } from "./test-view";

const BOARD = ["2s", "7s", "9s", "Kd", "3h"];
/** Player 1 has a flush, player 2 a pair of kings, player 3 folded. */
const ended = endedOf(
	[
		seatOf(0, handOf({ cards: ["As", "4s"], coins: 20, payout: 50 })),
		seatOf(1, handOf({ cards: ["Kh", "Qc"], coins: 20 })),
		seatOf(2, handOf({ coins: 10, folded: true })),
	],
	BOARD
);

describe("what is on the table", () => {
	test("the result of the last hand, at the chairs of who still sits", () => {
		const seats = [seatOf(0), seatOf(1, null, { user: null })];
		const shown = shownTable(viewOf({ seats }, { last: ended }));
		expect(shown.number).toBe(4);
		expect(shown.board).toEqual(BOARD);
		expect(shown.chairs).toHaveLength(6);
		expect(shown.chairs[0]?.hand?.payout).toBe(50);
		// Somebody else sits there now.
		expect(shown.chairs[1]?.hand).toBeNull();
		expect(shown.chairs[2]).toBeNull();
	});

	test("the hand that runs, and no old result after a minute", () => {
		const running = viewOf({ playing: true }, { last: ended });
		expect(shownTable(running).ended).toBeNull();
		const later = viewOf({}, { last: ended, now: "2030-01-01T00:01:00.000Z" });
		expect(shownTable(later).ended).toBeNull();
		expect(shownTable(later).number).toBe(5);
	});

	test("the viewer sits on the near side", () => {
		expect(slotOf(4, 4)).toBe(0);
		expect(slotOf(0, 4)).toBe(2);
		expect(slotOf(3, null)).toBe(3);
	});

	test("a blind is named until its player acts", () => {
		const { round } = viewOf({ playing: true });
		const big = seatOf(1, handOf({ bet: 2, coins: 2 }));
		const small = seatOf(0, handOf({ bet: 1, coins: 1 }));
		expect(blindOf(round, big, "scrap")).toBe("Big blind");
		expect(blindOf(round, small, "scrap")).toBe("Small blind");
		const acted = seatOf(1, handOf({ acted: true, bet: 2, coins: 2 }));
		expect(blindOf(round, acted, "scrap")).toBeNull();
	});
});

describe("the pots", () => {
	test("one pot has no parts", () => {
		const seats = [seatOf(0, handOf()), null, seatOf(2, handOf())];
		expect(potsAt(seats, true)).toEqual({ parts: [], total: 20 });
	});

	test("an all in splits off a side pot", () => {
		const seats = [
			seatOf(0, handOf({ coins: 10 }), { stack: 0 }),
			seatOf(1, handOf({ coins: 30 })),
			seatOf(2, handOf({ coins: 30 })),
		];
		const { parts, total } = potsAt(seats, true);
		expect(total).toBe(70);
		expect(parts.map(({ coins }) => coins)).toEqual([30, 40]);
		expect(parts[1]?.places).toEqual([1, 2]);
	});

	test("the winner and the five cards that won", () => {
		const winners = winnersOf(ended);
		expect(winners).toHaveLength(1);
		expect(winners[0]?.payout).toBe(50);
		expect(winners[0]?.rank?.name).toBe("flush");
		expect([...winningCards(ended)].sort()).toEqual(
			["2s", "4s", "7s", "9s", "As"].sort()
		);
		// Everybody else folded: no card was shown.
		const folded = endedOf([seatOf(0, handOf({ payout: 12 }))]);
		expect(winnersOf(folded)[0]?.rank).toBeNull();
		expect(winningCards(folded).size).toBe(0);
	});
});

describe("what the viewer can do", () => {
	const seats = [
		seatOf(0, handOf({ bet: 2, coins: 2 })),
		seatOf(1, handOf({ bet: 6, coins: 6 })),
	];
	const round = { button: 0, high: 6, playing: true, raise: 4, seats, turn: 0 };

	test("only on their own turn", () => {
		expect(ownOptions(viewOf(round, { mine: 0 }))).toEqual({
			call: 4,
			max: 102,
			min: 10,
		});
		expect(ownOptions(viewOf(round, { mine: 1 }))).toBeNull();
		expect(ownOptions(viewOf(round))).toBeNull();
	});

	test("raise by the pot, never past the limits", () => {
		const options = { call: 4, max: 102, min: 10 };
		// 8 in the pot and 4 to call: half of 12 on top of 6.
		expect(raiseSteps(options, 6, 8)).toEqual([
			{ label: "Min", to: 10 },
			{ label: "Half pot", to: 12 },
			{ label: "Pot", to: 18 },
			{ label: "All in", to: 102 },
		]);
		const short = { call: 4, max: 11, min: 10 };
		expect(raiseSteps(short, 6, 8).map(({ to }) => to)).toEqual([
			10, 11, 11, 11,
		]);
	});

	test("the slider ends at everything", () => {
		const range = { max: 103, min: 10 };
		expect(slideTo(5, range, 10)).toBe(10);
		expect(slideTo(90, range, 10)).toBe(90);
		expect(slideTo(100, range, 10)).toBe(103);
	});
});

describe("bringing coins", () => {
	test("within the limits of the table and the wallet", () => {
		expect(buyInRange("scrap", null)).toEqual({ max: 200, min: 40 });
		expect(buyInRange("scrap", 120)).toEqual({ max: 120, min: 40 });
		expect(buyInRange("scrap", 39)).toBeNull();
		// A top-up counts what is on the table.
		expect(buyInRange("scrap", 500, 150)).toEqual({ max: 50, min: 1 });
		expect(buyInRange("scrap", 500, 200)).toBeNull();
		expect(buyInSteps({ max: 200, min: 40 })).toEqual([40, 120, 200]);
		expect(buyInSteps({ max: 40, min: 40 })).toEqual([40]);
	});

	test("a top-up waits until the cards are gone", () => {
		const live = seatOf(0, handOf());
		const folded = seatOf(0, handOf({ folded: true }));
		const running = viewOf({ playing: true });
		expect(canTopUp(live, running)).toBe(false);
		expect(canTopUp(folded, running)).toBe(true);
		expect(canTopUp(seatOf(0), viewOf())).toBe(true);
		expect(canTopUp(seatOf(0, null, { stack: 200 }), viewOf())).toBe(false);
	});
});

test("an older answer never takes the table back", () => {
	const now = viewOf({ step: 3 });
	const old = viewOf({ step: 2 }, { now: "2030-01-01T00:00:01.000Z" });
	const kept = newerView(now, old) as PokerView;
	expect(kept.round.step).toBe(3);
	expect(kept.now).toBe(old.now);
	const next = viewOf({ number: 6 });
	expect(newerView(now, next)).toBe(next);
	const other = viewOf({ number: 1 }, { table: "refined" });
	expect(newerView(now, other)).toBe(other);
});
