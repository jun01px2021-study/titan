import { describe, expect, test } from "bun:test";

import {
	communityBonusPromise,
	communityBonusStarted,
	communityBonusText,
} from "./community-bonus";
import { communityBonusSchema } from "./community-goals";

const xp = { hours: 24, kind: "xp", strength: 100 } as const;
const drops = { hours: 1, kind: "drops", strength: 1 } as const;
const isValid = (bonus: object) =>
	communityBonusSchema.safeParse(bonus).success;

describe("community contract bonus", () => {
	test("each kind has limits of its own", () => {
		expect(isValid(xp)).toBe(true);
		expect(isValid(drops)).toBe(true);
		expect(isValid({ ...xp, strength: 200 })).toBe(true);
		expect(isValid({ ...xp, strength: 201 })).toBe(false);
		expect(isValid({ ...xp, strength: 9 })).toBe(false);
		expect(isValid({ ...drops, strength: 3 })).toBe(true);
		expect(isValid({ ...drops, strength: 4 })).toBe(false);
		expect(isValid({ ...drops, strength: 1.5 })).toBe(false);
		expect(isValid({ ...xp, hours: 73 })).toBe(false);
		expect(isValid({ ...xp, hours: 0 })).toBe(false);
	});

	test("says what it gives", () => {
		expect(communityBonusText(xp)).toBe("+100% XP");
		expect(communityBonusText({ ...drops, strength: 2 })).toBe(
			"+2 gems a drop"
		);
		expect(communityBonusPromise(xp)).toBe(
			"When the goal is met, every server gets +100% XP for 24 hours."
		);
		expect(communityBonusStarted(drops)).toBe(
			"Every server now gets +1 gem a drop for 1 hour."
		);
	});
});
