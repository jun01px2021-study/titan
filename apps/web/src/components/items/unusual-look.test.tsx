/// <reference types="bun" />
// The words for an Unusual copy and for the copies of an item (#1724).
import { expect, test } from "bun:test";

import { renderWithSwitches } from "@/lib/testing/render-with-switches";

import { UnusualEffectLine, unusualCopiesText } from "./unusual-look";

const FLAMES = { id: 13, name: "Burning Flames" };
const BEAMS = { id: 17, name: "Sunbeams" };

test("the effect has a line of its own", () => {
	expect(
		renderWithSwitches(<UnusualEffectLine unusual={FLAMES} />, null)
	).toContain("Unusual Effect: Burning Flames");
	expect(renderWithSwitches(<UnusualEffectLine unusual={null} />, null)).toBe(
		""
	);
});

test("an item in general says which of your copies are Unusual", () => {
	expect(unusualCopiesText(5, undefined)).toBeNull();
	expect(unusualCopiesText(5, [])).toBeNull();
	expect(unusualCopiesText(1, [{ count: 1, effect: FLAMES }])).toBe(
		"Your copy is Unusual: Burning Flames"
	);
	expect(unusualCopiesText(5, [{ count: 1, effect: FLAMES }])).toBe(
		"1 of your 5 copies is Unusual: Burning Flames"
	);
	expect(
		unusualCopiesText(5, [
			{ count: 2, effect: FLAMES },
			{ count: 1, effect: BEAMS },
		])
	).toBe("3 of your 5 copies are Unusual: Burning Flames x2, Sunbeams");
});
