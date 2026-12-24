import { describe, expect, test } from "bun:test";
import {
	COLOURED_GEM_CHANGE_MAX,
	COLOURED_GEM_CHANGE_RATE,
} from "@hype/contracts/coloured-gem-rules";

import { changeQuote, gemsOf, mostFor } from "./gem-math";

describe("changing the colour of gems (#184)", () => {
	test("three of one colour make one of another; the rest stays", () => {
		expect([0, 2, 3, 5, 6].map(mostFor)).toEqual([0, 0, 1, 1, 2]);
		expect(mostFor(COLOURED_GEM_CHANGE_RATE * 5000)).toBe(
			COLOURED_GEM_CHANGE_MAX
		);
	});

	test("the cost is shown only for an amount the balance pays for", () => {
		expect(changeQuote(" 2 ", 7)).toEqual({ amount: 2, cost: 6 });
		for (const typed of ["", "0", "-1", "1.5", "1e1", "3", "two"]) {
			expect(changeQuote(typed, 7)).toBeNull();
		}
	});

	test("a colour the answer does not have reads zero", () => {
		expect(gemsOf(undefined, "red")).toEqual({ balance: 0, earnedToday: 0 });
	});
});
