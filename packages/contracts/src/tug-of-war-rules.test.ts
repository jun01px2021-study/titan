// The rope of Black vs White (#380): the score of a side and who wins.
import { describe, expect, test } from "bun:test";

import {
	TUG_MIN_PLAYERS,
	tugLeader,
	tugPosition,
	tugPulled,
	tugScore,
} from "./tug-of-war-rules";

describe("the score of a side", () => {
	test("is XP per active player, so the bigger side does not win by size", () => {
		expect(tugScore(100_000, 100)).toBe(1000);
		expect(tugScore(30_000, 20)).toBe(1500);
	});

	test("a side of a few players shares its XP by five", () => {
		expect(tugScore(5000, 1)).toBe(5000 / TUG_MIN_PLAYERS);
		expect(tugScore(0, 0)).toBe(0);
	});
});

describe("the rope", () => {
	test("moves to the side with the higher score, and stops at its end", () => {
		expect(tugPosition({ black: 100, white: 100 }, 1000)).toBe(0);
		expect(tugPosition({ black: 600, white: 100 }, 1000)).toBe(-0.5);
		expect(tugPosition({ black: 100, white: 600 }, 1000)).toBe(0.5);
		expect(tugPosition({ black: 9000, white: 0 }, 1000)).toBe(-1);
	});

	test("is won with the whole lead, not a point less", () => {
		expect(tugPulled({ black: 1000, white: 1 }, 1000)).toBeNull();
		expect(tugPulled({ black: 1000, white: 0 }, 1000)).toBe("black");
		expect(tugPulled({ black: 0, white: 1000 }, 1000)).toBe("white");
	});

	test("nobody leads at the same score", () => {
		expect(tugLeader({ black: 5, white: 5 })).toBeNull();
		expect(tugLeader({ black: 5, white: 6 })).toBe("white");
	});
});
