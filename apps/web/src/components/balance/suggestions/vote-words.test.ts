import { expect, test } from "bun:test";

import { shareFor, voteLine } from "./vote-words";

test("a vote says what it still needs", () => {
	expect(voteLine(0, 0)).toBe("10 more votes needed, and 60% for it.");
	expect(voteLine(8, 1)).toBe("1 more vote needed, and 60% for it.");
});

test("with enough votes it says whether it passes", () => {
	expect(voteLine(6, 4)).toBe("Passing now with 60% for it.");
	expect(voteLine(5, 5)).toBe("Not passing now: 50% for it, 60% needed.");
	// 59.9% must not read as the 60% it needs.
	expect(shareFor(599, 401)).toBe(59);
	expect(voteLine(599, 401)).toBe("Not passing now: 59% for it, 60% needed.");
});

test("a vote that is over says how it ended", () => {
	expect(voteLine(0, 0, true)).toBe("Nobody voted.");
	expect(voteLine(9, 3, true)).toBe("12 votes, 75% for it.");
});
