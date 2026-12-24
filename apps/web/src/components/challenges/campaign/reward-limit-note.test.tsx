import { describe, expect, test } from "bun:test";
import type { RewardAllowance } from "@hype/contracts/challenge-reward-limit";
import { renderToStaticMarkup } from "react-dom/server";

import { NOW_MS } from "./campaign-test-data";
import { RewardLimitNote } from "./reward-limit-note";

const note = (allowance?: RewardAllowance) =>
	renderToStaticMarkup(
		<RewardLimitNote allowance={allowance} nowMs={NOW_MS} />
	);

const today = (used: number): RewardAllowance => ({
	day: { limit: 3, resetsAt: "2026-06-11T00:00:00.000Z", used },
	week: null,
});

describe("the reward limit above the campaigns", () => {
	test("is not there without a limit", () => {
		expect(note()).toBe("");
		expect(note({ day: null, week: null })).toBe("");
	});

	test("counts the rewards, and warns only when none is left", () => {
		expect(note(today(1))).toContain("1 of 3 rewards today");
		expect(note(today(1))).not.toContain("pays no reward");
		const full = note(today(3));
		expect(full).toContain("3 of 3 rewards today, more in 12 h");
		expect(full).toContain("pays no reward");
	});
});
