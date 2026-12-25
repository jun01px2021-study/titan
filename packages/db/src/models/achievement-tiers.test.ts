// The rows of told achievement tiers (#343): the unique index that keeps one
// row per player, achievement and tier.
import { describe, expect, test } from "bun:test";
import { Types } from "mongoose";

import { AchievementTierModel } from "./achievement-tiers";

type IndexSpec = [Record<string, unknown>, Record<string, unknown>];

const row = (tier: number) =>
	new AchievementTierModel({
		achievement: "body-count",
		markedAt: new Date(),
		tier,
		told: false,
		userId: new Types.ObjectId(),
	});

describe("achievement tier model", () => {
	test("one row per player, achievement and tier", () => {
		const index = (AchievementTierModel.schema.indexes() as IndexSpec[]).find(
			([, options]) => options.name === "achievement_tiers_user_tier_unique"
		);
		expect(index?.[0]).toEqual({ achievement: 1, tier: 1, userId: 1 });
		expect(index?.[1].unique).toBe(true);
	});

	test("takes no coin yet and the four coins, nothing else", () => {
		for (const tier of [-1, 0, 1, 2, 3]) {
			expect(row(tier).validateSync()).toBeUndefined();
		}
		expect(row(-2).validateSync()).toBeDefined();
		expect(row(4).validateSync()).toBeDefined();
	});
});
