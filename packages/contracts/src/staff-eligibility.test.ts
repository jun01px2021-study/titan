import { describe, expect, test } from "bun:test";

import { ELIGIBILITY_RULES } from "./staff-eligibility";

describe("staff requirements (#1509)", () => {
	const { admin, moderator } = ELIGIBILITY_RULES;

	test("moderator stays at or under admin on every line", () => {
		const pairs = [
			[moderator.accountDays, admin.accountDays],
			[moderator.activeDays?.days, admin.activeDays?.days],
			[moderator.cleanDays, admin.cleanDays],
			[moderator.hours, admin.hours],
			[moderator.level, admin.level],
			[Number(moderator.discord), Number(admin.discord)],
		];
		for (const [mod, adm] of pairs) {
			expect(mod ?? 0).toBeLessThanOrEqual(adm ?? 0);
		}
	});

	test("only admin asks for a moderator's record", () => {
		expect(admin.moderatorDays).toBeGreaterThan(0);
		expect(admin.staffCases?.cases).toBeGreaterThan(0);
		for (const [position, rules] of Object.entries(ELIGIBILITY_RULES)) {
			if (position !== "admin") {
				expect(rules.moderatorDays).toBeUndefined();
				expect(rules.staffCases).toBeUndefined();
			}
		}
	});
});
