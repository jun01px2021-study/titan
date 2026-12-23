// The gate of one-life, one-round and timed objectives (./gate, the reference
// of include/titan/lawextra.inc), above all stacked parts (#1003): a set only
// counts when it is made in one life AND within the time.
import { describe, expect, test } from "bun:test";

import {
	type LawGate,
	lawStateAccept,
	lawStateOnLife,
	newLawGateState,
} from "./gate";

/** Which of these events count; "spawn" is the player's next life. */
function counted(gate: LawGate, events: readonly (number | "spawn")[]) {
	const state = newLawGateState();
	return events.filter((at) => {
		if (at === "spawn") {
			lawStateOnLife(gate, state);
			return false;
		}
		return lawStateAccept(gate, state, 1, at, 0);
	});
}

describe("one part", () => {
	test("three in one life count once for every three", () => {
		expect(counted({ streakMax: 2 }, [1, 2, 3, 4, 5, 6, 7])).toEqual([3, 6]);
		expect(counted({ streakMax: 2 }, [1, 2, "spawn", 3, 4, 5])).toEqual([5]);
	});

	test("three within 10 seconds, whatever the lives", () => {
		const gate = { timerCount: 2, timerSeconds: 10 };
		expect(counted(gate, [1, 2, "spawn", 3])).toEqual([3]);
		expect(counted(gate, [1, 2, 20, 21, 22])).toEqual([22]);
	});
});

describe("three in one life within 10 seconds", () => {
	const gate = { streakMax: 2, timerCount: 2, timerSeconds: 10 };

	test("counts a set that is both, again and again", () => {
		expect(counted(gate, [1, 2, 3])).toEqual([3]);
		expect(counted(gate, [1, 2, 3, 4, 5, 6])).toEqual([3, 6]);
	});

	test("does not count a set over two lives", () => {
		expect(counted(gate, [1, 2, "spawn", 3])).toEqual([]);
		expect(counted(gate, [1, 2, "spawn", 3, 4, 5])).toEqual([5]);
	});

	test("does not count a set that takes too long, but the same life can go on", () => {
		expect(counted(gate, [1, 8, 15])).toEqual([]);
		expect(counted(gate, [1, 8, 15, 16, 17])).toEqual([17]);
	});
});
