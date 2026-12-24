// What poker hands are worth (#848): every hand out of seven cards, kickers,
// the ace on both ends of a straight, and ties.
import { describe, expect, test } from "bun:test";

import { compareRanks, POKER_HANDS, rankHand, rankText } from "./poker-ranks";

const hand = (text: string) => text.split(" ");
function rankOf(text: string) {
	const rank = rankHand(hand(text));
	if (!rank) {
		throw new Error(`No rank for ${text}`);
	}
	return rank;
}
const winner = (a: string, b: string) =>
	Math.sign(compareRanks(rankOf(a), rankOf(b)));

describe("the best five of seven", () => {
	test.each([
		["Ah Kh Qh Jh Th 2c 3d", "Royal flush"],
		["9h Kh Qh Jh Th 2c 3d", "Straight flush, king high"],
		["Ah 2h 3h 4h 5h Kc Kd", "Straight flush, 5 high"],
		["9s 9h 9d 9c Ah Kc Kd", "Four 9s"],
		["9s 9h 9d Kc Kd Kh 2c", "Full house, kings over 9s"],
		["Ts Th Td Kc Kd Qh Qc", "Full house, 10s over kings"],
		["As Ks 9s 4s 2s Ad Ac", "Flush, ace high"],
		["Ah Kc Qh Jd Ts 2c 3d", "Straight, ace high"],
		["Ah 2c 3h 4h 5d Kc Kd", "Straight, 5 high"],
		["Ah 2c 3h 4h 5d 6c Kd", "Straight, 6 high"],
		["Th Td Tc Ks 2d 4c 6h", "Three 10s"],
		["As Ah Kd Kc Qs Qd 2c", "Two pair, aces and kings"],
		["7h 7d Kc Qs 2d 4c 9h", "Pair of 7s"],
		["Qh Kh Ah 2c 3d 7s 9c", "High card, ace"],
		["2h 4h 6c 8d 9s", "High card, 9"],
	])("%s is %s", (cards, text) => {
		expect(rankText(rankOf(cards))).toBe(text);
	});

	test("a straight does not go around the ace", () => {
		expect(rankOf("Qh Kc Ah 2d 3s 7c 8c").name).toBe("high-card");
	});

	test("four to a straight flush and a fifth of the suit is a flush", () => {
		expect(rankOf("5h 6h 7h 8h Kh 9c 2d").name).toBe("flush");
	});

	test("shows the five cards that count, the ace low in a five high", () => {
		expect(rankOf("Ah 2h 3h 4h 5h Kc Kd").cards).toEqual(
			hand("5h 4h 3h 2h Ah")
		);
		expect(rankOf("2c Ad 7h 7d Kc Qs 4c").cards).toEqual(
			hand("7h 7d Ad Kc Qs")
		);
	});

	test("does not depend on the order of the cards", () => {
		const cards = hand("9s 9h 9d Kc Kd Kh 2c");
		const { score } = rankOf(cards.join(" "));
		for (let i = 0; i < cards.length; i += 1) {
			const turned = [...cards.slice(i), ...cards.slice(0, i)];
			expect(rankHand(turned)?.score).toEqual(score);
		}
	});

	test("there is none before the flop", () => {
		expect(rankHand(hand("Ah Ad"))).toBeNull();
		expect(rankHand([])).toBeNull();
	});
});

describe("two hands against each other", () => {
	test("every name beats the ones before it", () => {
		const examples = [
			"Ah Kd Qc Js 9h",
			"2h 2d 3c 4s 5h",
			"2h 2d 3c 3s 4h",
			"2h 2d 2c 3s 4h",
			"Ah 2d 3c 4s 5h",
			"2h 3h 4h 5h 7h",
			"2h 2d 2c 3s 3h",
			"2h 2d 2c 2s 3h",
			"Ah 2h 3h 4h 5h",
		];
		expect(examples.map((cards) => rankOf(cards).name)).toEqual([
			...POKER_HANDS,
		]);
		for (const [i, cards] of examples.entries()) {
			for (const lower of examples.slice(0, i)) {
				expect(winner(cards, lower)).toBe(1);
				expect(winner(lower, cards)).toBe(-1);
			}
		}
	});

	test.each([
		["the pair", "Kh Kd 2c 3s 4h", "Qh Qd Ac Ks Jh", 1],
		["the kicker of a pair", "Ah Ad Kc 7s 2d", "As Ac Qc 7s 2d", 1],
		["the last kicker", "Ah Ad Kc 7s 3d", "As Ac Kd 7h 2d", 1],
		["the second pair", "Ah Ad 9c 9s 2d", "As Ac 8c 8s Kd", 1],
		["the fifth card of a flush", "Ah Kh 9h 7h 3h", "As Ks 9s 7s 2s", 1],
		["the three of a full house", "3h 3d 3c 2s 2h", "2d 2c 2s Ah Ad", 1],
		["the wheel is the lowest", "Ah 2d 3c 4s 5h", "2h 3d 4c 5s 6h", -1],
		["suits do not count", "Ah Kh 9h 7h 3h", "As Ks 9s 7s 3s", 0],
	])("%s", (_name, a, b, result) => {
		expect(winner(a, b)).toBe(result);
	});

	test("a sixth and seventh card never break a tie", () => {
		const board = "Ah Kd Qc Js Th";
		expect(winner(`${board} 2c 3c`, `${board} 9c 9d`)).toBe(0);
		expect(winner("As Ah Kd Kc Qs Qd 2c", "As Ah Kd Kc Qs 3d 2c")).toBe(0);
	});
});
