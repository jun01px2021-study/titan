/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import type { Rng } from "@hype/contracts/daily-games/rng";
import { POKER_SEATS } from "@hype/contracts/poker-rules";

import {
	DECK,
	dealPractice,
	knownTo,
	newPractice,
	PRACTICE_CHAIR,
	PRACTICE_STACK,
	type Practice,
	playPractice,
	practiceView,
} from "./practice";
import { playBot, winChance } from "./practice-bots";
import { practiceStatus, practiceWait } from "./practice-words";
import { shownTable, winnersOf } from "./table-state";

const YOU = { avatar: "", id: "you", name: "You", nameColor: "", steamId: "" };
const HANDS = 12;
/** The bots think a lot; a busy machine needs more than the usual 5 s. */
const PATIENCE = 30_000;
const MOVES = 400;

/** The same numbers every time. */
function rngOf(seed: number): Rng {
	let state = seed;
	return () => {
		state = (state * 48_271) % 2_147_483_647;
		return state / 2_147_483_647;
	};
}

const coinsOf = ({ hand, stacks }: Practice): number =>
	hand
		? hand.seats.reduce((sum, seat) => sum + seat.stack + seat.coins, 0)
		: stacks.reduce((sum, stack) => sum + stack, 0);

/** Plays the hand to its end; every chair is played as a bot. */
function playOut(start: Practice, rng: Rng): Practice {
	let game = start;
	for (let i = 0; game.hand && i < MOVES; i += 1) {
		const next = playBot(game, rng);
		expect(next).not.toBe(game);
		game = next;
	}
	return game;
}

describe("the practice table", () => {
	test("the deck has every card once", () => {
		expect(new Set(DECK).size).toBe(52);
	});

	test("nothing is drawn before the first deal", () => {
		const view = practiceView(newPractice(), YOU);
		expect(view.round.playing).toBe(false);
		expect(view.round.seats).toHaveLength(POKER_SEATS);
		expect(practiceStatus(view)).toBe("Five bots are ready");
	});

	test(
		"bots play legal hands to the end and no coin gets lost",
		() => {
			const rng = rngOf(7);
			let game = newPractice();
			let showdowns = 0;
			for (let i = 1; i <= HANDS; i += 1) {
				const brings = game.stacks.map((stack) => stack || PRACTICE_STACK);
				const coins = brings.reduce((sum, stack) => sum + stack, 0);
				game = dealPractice(game, rng);
				expect(coinsOf(game)).toBe(coins);
				game = playOut(game, rng);
				expect(game.hand).toBeNull();
				expect(game.number).toBe(i);
				expect(coinsOf(game)).toBe(coins);
				const { ended } = shownTable(practiceView(game, YOU));
				expect(ended && winnersOf(ended).length).toBeGreaterThan(0);
				showdowns += game.last?.board.length === 5 ? 1 : 0;
			}
			expect(showdowns).toBeGreaterThan(0);
		},
		PATIENCE
	);

	test("the page never gets the closed cards of a bot", () => {
		const game = dealPractice(newPractice(), rngOf(3));
		const text = JSON.stringify(practiceView(game, YOU));
		for (let place = 0; place < POKER_SEATS; place += 1) {
			for (const card of knownTo(game, place).cards) {
				expect(text).not.toContain(`"${card}"`);
			}
		}
	});

	test("a move the rules forbid changes nothing", () => {
		const game = dealPractice(newPractice(), rngOf(3));
		expect(playPractice(game, "check")).toBe(game);
		expect(playPractice(game, "raise", 1)).toBe(game);
		expect(dealPractice(game, rngOf(4))).toBe(game);
	});

	test("whoever has nothing left gets new coins with the next hand", () => {
		const stacks = newPractice().stacks.map((stack, place) =>
			place === PRACTICE_CHAIR ? 0 : stack
		);
		const broke = { ...newPractice(), stacks };
		expect(practiceWait(practiceView(broke, YOU))).toContain(
			"1,000 practice coins"
		);
		const game = dealPractice(broke, rngOf(5));
		expect(coinsOf(game)).toBe(PRACTICE_STACK * POKER_SEATS);
	});

	test("a bot knows a strong hand from a weak one", () => {
		const board: string[] = [];
		const aces = winChance({ board, cards: ["As", "Ah"] }, 1, rngOf(1));
		const weak = winChance({ board, cards: ["7s", "2h"] }, 1, rngOf(1));
		expect(aces).toBeGreaterThan(0.7);
		expect(weak).toBeLessThan(0.5);
	});
});
