import { describe, expect, test } from "bun:test";
import {
	communityOvertimeInputSchema,
	communityOvertimeStagesSchema,
} from "./community-goals";
import {
	COMMUNITY_OVERTIME_STAGES,
	communityOvertimeTargets,
	nextOvertimeStage,
	overtimeNextText,
	overtimePercent,
	overtimeStagesReached,
	overtimeStageText,
} from "./community-overtime";

const targets = communityOvertimeTargets(550, COMMUNITY_OVERTIME_STAGES);

describe("Overtime stages", () => {
	test("a goal of 550 gives the points and chests of the issue", () => {
		expect(targets.map((t) => t.points)).toEqual([275, 550, 825, 1100, 1650]);
		expect(targets.map(overtimeStageText)).toEqual([
			"1 Uncommon chest",
			"1 Rare chest",
			"1 Rare chest",
			"1 Epic chest",
			"1 Legendary chest",
		]);
		expect(targets.map((t) => t.stage)).toEqual([1, 2, 3, 4, 5]);
	});

	test("a stage is reached at its number, not one point before", () => {
		expect(overtimeStagesReached(targets, 0)).toBe(0);
		expect(overtimeStagesReached(targets, 274)).toBe(0);
		expect(overtimeStagesReached(targets, 275)).toBe(1);
		expect(overtimeStagesReached(targets, 1649)).toBe(4);
		expect(overtimeStagesReached(targets, 99_999)).toBe(5);
	});

	test("an odd goal rounds a stage up", () => {
		const [first] = communityOvertimeTargets(1001, COMMUNITY_OVERTIME_STAGES);
		expect(first?.points).toBe(501);
	});

	test("the week's multiplier counts for the chests, not for the points", () => {
		const [first, second] = communityOvertimeTargets(
			550,
			COMMUNITY_OVERTIME_STAGES,
			1.5
		);
		expect(second?.points).toBe(550);
		expect(first && overtimeStageText(first)).toBe("2 Uncommon chests");
		expect(second && overtimeStageText(second)).toBe(
			"1 Rare chest and 1 Uncommon chest"
		);
	});

	test("the next stage, the bar and the words follow the points", () => {
		const at = (points: number) => ({ points, stages: targets });
		expect(nextOvertimeStage(at(275))?.stage).toBe(2);
		expect(overtimePercent(at(825))).toBe(50);
		expect(overtimePercent(at(5000))).toBe(100);
		expect(overtimeNextText(at(0))).toBe(
			"Stage 1 of 5 at 275 points: 1 Uncommon chest for everyone who helps in Overtime."
		);
		expect(nextOvertimeStage(at(1650))).toBeNull();
		expect(overtimeNextText(at(1650))).toContain(
			"All Overtime stages are done"
		);
	});

	test("staff can only save stages that go up", () => {
		expect(
			communityOvertimeStagesSchema.safeParse(COMMUNITY_OVERTIME_STAGES).success
		).toBe(true);
		const stage = { count: 1, share: 50, tier: "rare" };
		const input = (stages: unknown) =>
			communityOvertimeInputSchema.safeParse({
				reason: "Less for next week",
				stages,
			}).success;
		expect(input([stage, { ...stage, share: 60 }])).toBe(true);
		expect(input([stage, stage])).toBe(false);
		expect(input([])).toBe(false);
		expect(input([{ ...stage, count: 6 }])).toBe(false);
	});
});
