/// <reference types="bun" />
import { expect, test } from "bun:test";

import { rewardBadge } from "./reward-badge";

test("a reward's picture says how many it gives, a single item says nothing", () => {
	expect(rewardBadge(500)).toBe("x500");
	expect(rewardBadge(1000)).toBe("x1,000");
	expect(rewardBadge(10_000)).toBe("x10K");
	expect(rewardBadge(2)).toBe("x2");
	expect(rewardBadge(1)).toBeNull();
	expect(rewardBadge(0)).toBeNull();
});
