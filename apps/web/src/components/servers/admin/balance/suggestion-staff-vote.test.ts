/// <reference types="bun" />

// When the card of a passed change also shows what staff vote on (#2002).
import { describe, expect, test } from "bun:test";

import { isOtherChange } from "./suggestion-staff-vote";

const damage = (value: string) => [{ name: "damage bonus", value }];
const SUGGESTED = { after: damage("1.2"), before: damage("1") };

describe("isOtherChange", () => {
	test("a vote on what players voted for is shown once", () => {
		expect(isOtherChange({ ...SUGGESTED }, SUGGESTED)).toBe(false);
	});

	test("other values by staff are shown", () => {
		expect(
			isOtherChange({ ...SUGGESTED, after: damage("1.1") }, SUGGESTED)
		).toBe(true);
	});

	test("so is a weapon that changed since", () => {
		expect(
			isOtherChange({ ...SUGGESTED, before: damage("1.05") }, SUGGESTED)
		).toBe(true);
	});
});
