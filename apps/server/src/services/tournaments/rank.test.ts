import { describe, expect, test } from "bun:test";

import { inOrder, type RoundPlayer } from "./rank";

const at = (minute: number) => new Date(Date.UTC(2027, 0, 4, 0, minute));

const player = (
	userId: string,
	over: Partial<RoundPlayer> = {}
): RoundPlayer => ({
	completedAt: null,
	enteredAt: at(0),
	lastRank: null,
	progress: 0,
	userId,
	...over,
});

const order = (players: RoundPlayer[]) => inOrder(players).map((p) => p.userId);

describe("the tie rule", () => {
	test("finished first, then more progress", () => {
		expect(
			order([
				player("half", { progress: 5 }),
				player("late", { completedAt: at(30), progress: 10 }),
				player("none"),
				player("first", { completedAt: at(20), progress: 10 }),
			])
		).toEqual(["first", "late", "half", "none"]);
	});

	test("equal in the round: the round before, then who joined first", () => {
		const done = { completedAt: at(20), progress: 10 };
		expect(
			order([
				player("a", { ...done, lastRank: 7 }),
				player("b", { ...done, lastRank: 2 }),
			])
		).toEqual(["b", "a"]);
		expect(
			order([
				player("a", { ...done, enteredAt: at(9) }),
				player("b", { ...done, enteredAt: at(3) }),
			])
		).toEqual(["b", "a"]);
	});

	test("nothing else left: the older account, whatever the first order", () => {
		const one = player("65a0", { progress: 3 });
		const two = player("65b0", { progress: 3 });
		expect(order([one, two])).toEqual(["65a0", "65b0"]);
		expect(order([two, one])).toEqual(["65a0", "65b0"]);
	});
});
