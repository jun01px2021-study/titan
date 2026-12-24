import { describe, expect, test } from "bun:test";

import { typedStages } from "./overtime-form";

const row = (share: string, count = "1") => ({
	count,
	share,
	tier: "rare" as const,
});

describe("typedStages", () => {
	test("takes whole numbers with shares that go up", () => {
		expect(typedStages([row("50"), row("100", "2")])).toEqual([
			{ count: 1, share: 50, tier: "rare" },
			{ count: 2, share: 100, tier: "rare" },
		]);
	});

	test("refuses a share that does not go up, and numbers out of range", () => {
		expect(typedStages([row("50"), row("50")])).toBeNull();
		expect(typedStages([row("100"), row("50")])).toBeNull();
		expect(typedStages([row("1001")])).toBeNull();
		expect(typedStages([row("50", "6")])).toBeNull();
		expect(typedStages([row("")])).toBeNull();
	});
});
