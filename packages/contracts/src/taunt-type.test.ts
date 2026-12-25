import { describe, expect, test } from "bun:test";

import { TAUNT_FUNCTION_FORMAT, TAUNT_SLUGS } from "./taunt-type";
import { TAUNTS, titanTauntDefindex, titanTauntOf } from "./taunts";

describe("custom taunt slugs", () => {
	test("are the ones of the full list, in its order", () => {
		expect(TAUNTS.map(({ slug }) => slug)).toEqual([...TAUNT_SLUGS]);
	});

	test("are the only functions a taunt may have", () => {
		for (const { slug } of TAUNTS) {
			expect(slug).toMatch(TAUNT_FUNCTION_FORMAT);
		}
		expect("not-a-taunt").not.toMatch(TAUNT_FUNCTION_FORMAT);
		expect("").not.toMatch(TAUNT_FUNCTION_FORMAT);
	});

	test("have a number of their own in a TF2 loadout (#2014)", () => {
		for (const { slug } of TAUNTS) {
			expect(titanTauntOf(titanTauntDefindex(slug) ?? 0)?.slug).toBe(slug);
		}
		expect(titanTauntOf(1157)).toBeUndefined();
		expect(titanTauntDefindex("not-a-taunt")).toBeUndefined();
	});
});
