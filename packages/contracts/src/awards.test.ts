import { describe, expect, test } from "bun:test";

import { AWARD_IDS, AWARDS, awardOf, awardTotal } from "./awards";
import { awardBodySchema } from "./post-extras";
import { POST_HIGHLIGHT_GEMS } from "./social-limits";

describe("the awards", () => {
	test("cheapest first, up to the price of a highlight", () => {
		const prices = AWARDS.map((award) => award.gems);
		expect(prices).toEqual([...prices].sort((a, b) => a - b));
		expect(Math.max(...prices)).toBe(POST_HIGHLIGHT_GEMS);
		expect(Math.min(...prices)).toBeGreaterThan(0);
	});

	test("each id and name is there once", () => {
		expect(new Set(AWARD_IDS).size).toBe(AWARDS.length);
		expect(new Set(AWARDS.map((award) => award.name)).size).toBe(AWARDS.length);
	});

	test("an id finds its award, another one nothing", () => {
		expect(awardOf("helpful")).toMatchObject({ gems: 100, name: "Helpful" });
		expect(awardOf("gone")).toBeUndefined();
	});

	test("the total adds up the counts", () => {
		expect(awardTotal([])).toBe(0);
		expect(
			awardTotal([
				{ award: "nice", count: 2 },
				{ award: "funny", count: 3 },
			])
		).toBe(5);
	});

	test("a request names an award of the list and its price", () => {
		const ok = (body: unknown) => awardBodySchema.safeParse(body).success;
		expect(ok({ award: "nice", gems: 50 })).toBe(true);
		expect(ok({ award: "gone", gems: 50 })).toBe(false);
		expect(ok({ award: "nice" })).toBe(false);
		expect(ok({ award: "nice", gems: 0 })).toBe(false);
	});
});
