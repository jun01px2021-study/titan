import { describe, expect, test } from "bun:test";

import {
	COMMUNITY_REWARD_GEM_BUDGET,
	COMMUNITY_REWARD_TIERS,
	COMMUNITY_REWARD_TOP,
	COMMUNITY_TOP_TEXT,
	communityPlaceReward,
	communityPlacesText,
	communityRewardOwed,
	communityRewardText,
	communityRewardTier,
} from "./community-rewards";

/** Gems and chests at a rough $ value, to compare places. */
const CHEST_VALUE = { epic: 40, legendary: 100, rare: 15, uncommon: 5 };
const worthOf = (rank: number) => {
	const t = communityRewardTier(rank);
	return t
		? t.gems * 0.3 +
				t.chests.reduce((sum, c) => sum + CHEST_VALUE[c.tier] * c.count, 0)
		: 0;
};

describe("community reward tiers", () => {
	test("every place is in exactly one tier, in order, the last one open", () => {
		let next = 1;
		for (const tier of COMMUNITY_REWARD_TIERS.slice(0, -1)) {
			expect(tier.from).toBe(next);
			expect(tier.to ?? 0).toBeGreaterThanOrEqual(tier.from);
			next = (tier.to ?? 0) + 1;
		}
		expect(next).toBe(COMMUNITY_REWARD_TOP + 1);
		expect(COMMUNITY_REWARD_TIERS.at(-1)).toMatchObject({
			from: next,
			to: null,
		});
	});

	test.each([
		[1, "3 Legendary chests and 1,000 gems"],
		[3, "3 Legendary chests and 1,000 gems"],
		[4, "2 Legendary chests and 400 gems"],
		[10, "2 Legendary chests and 400 gems"],
		[11, "2 Legendary chests and 150 gems"],
		[25, "2 Legendary chests and 150 gems"],
		[26, "1 Legendary chest, 1 Epic chest and 50 gems"],
		[50, "1 Legendary chest, 1 Epic chest and 50 gems"],
		[51, "1 Legendary chest and 1 Rare chest"],
		[100, "1 Legendary chest and 1 Rare chest"],
		[101, "1 Legendary chest"],
		[5000, "1 Legendary chest"],
	])("place %i earns %s", (rank, text) => {
		expect(communityPlaceReward(rank)).toBe(text);
	});

	test("no place, no reward", () => {
		for (const rank of [0, -1, 1.5, Number.NaN]) {
			expect(communityRewardTier(rank)).toBeNull();
		}
		expect(communityPlaceReward(null)).toBeNull();
	});

	test("a full top 100 costs the gem budget", () => {
		let gems = 0;
		for (let rank = 1; rank <= COMMUNITY_REWARD_TOP; rank += 1) {
			gems += communityRewardTier(rank)?.gems ?? 0;
		}
		expect(gems).toBe(COMMUNITY_REWARD_GEM_BUDGET);
	});

	test("a better place never earns less", () => {
		for (let rank = 2; rank <= COMMUNITY_REWARD_TOP + 1; rank += 1) {
			expect(worthOf(rank - 1)).toBeGreaterThanOrEqual(worthOf(rank));
		}
	});

	test("every tier holds the Legendary chest of the goal", () => {
		for (const tier of COMMUNITY_REWARD_TIERS) {
			expect(tier.chests[0]?.tier).toBe("legendary");
		}
	});
});

describe("what is owed when the week ends", () => {
	const owed = (rank: number, paid: boolean) => {
		const tier = communityRewardTier(rank);
		return tier ? communityRewardText(communityRewardOwed(tier, paid)) : null;
	};

	test("the goal's chest comes off once", () => {
		expect(owed(1, true)).toBe("2 Legendary chests and 1,000 gems");
		expect(owed(11, true)).toBe("1 Legendary chest and 150 gems");
		expect(owed(26, true)).toBe("1 Epic chest and 50 gems");
		expect(owed(51, true)).toBe("1 Rare chest");
		expect(owed(101, true)).toBe("");
	});

	test("a player who got no chest yet is owed all of it", () => {
		expect(owed(1, false)).toBe("3 Legendary chests and 1,000 gems");
		expect(owed(101, false)).toBe("1 Legendary chest");
	});

	test("the tiers themselves do not change", () => {
		expect(communityPlaceReward(1)).toBe("3 Legendary chests and 1,000 gems");
	});
});

test("the words", () => {
	expect(COMMUNITY_REWARD_TIERS.map(communityPlacesText)).toEqual([
		"#1 to #3",
		"#4 to #10",
		"#11 to #25",
		"#26 to #50",
		"#51 to #100",
		"#101 and below",
	]);
	expect(COMMUNITY_TOP_TEXT).toBe(
		"Places 1 to 100 get more when the week ends, up to 3 Legendary chests and 1,000 gems."
	);
});
