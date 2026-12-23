import { describe, expect, test } from "bun:test";

import { tradeBanDays, tradeBanState } from "./trade-ban-format";

describe("tradeBanDays", () => {
	test("reads a picked length", () => {
		expect(tradeBanDays("30", "")).toBe(30);
		expect(tradeBanDays("forever", "5")).toBeNull();
	});

	test("takes whole days up to ten years", () => {
		expect(tradeBanDays("custom", " 45 ")).toBe(45);
		expect(tradeBanDays("custom", "3650")).toBe(3650);
		for (const wrong of ["", "0", "3651", "1.5", "-2", "ten"]) {
			expect(tradeBanDays("custom", wrong)).toBeUndefined();
		}
	});
});

describe("tradeBanState", () => {
	const ban = { active: true, appeal: null, liftedAt: null };
	const appeal = {
		answer: null,
		decidedAt: null,
		decidedBy: null,
		message: "I was hacked, please look again.",
		sentAt: "2026-12-23T00:00:00.000Z",
		status: "open" as const,
	};

	test("names an open appeal before the ban itself", () => {
		expect(tradeBanState(ban).label).toBe("In force");
		expect(tradeBanState({ ...ban, appeal }).label).toBe("Appeal to answer");
	});

	test("a ban that is over needs nothing, also with an appeal", () => {
		expect(tradeBanState({ ...ban, active: false, appeal }).label).toBe(
			"Ended"
		);
		expect(
			tradeBanState({
				...ban,
				active: false,
				liftedAt: "2026-12-23T00:00:00.000Z",
			}).label
		).toBe("Lifted");
	});
});
