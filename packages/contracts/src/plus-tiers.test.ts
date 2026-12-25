import { describe, expect, test } from "bun:test";

import { PLUS_TIERS, plusTierFor, tierById } from "./plus-tiers";

describe("plus loyalty tiers", () => {
	test("tiers climb in order and indexes match", () => {
		PLUS_TIERS.forEach((t, i) => {
			expect(t.index).toBe(i + 1);
			if (i > 0) {
				expect(t.months).toBeGreaterThan(PLUS_TIERS[i - 1]?.months ?? 0);
			}
		});
	});

	test("a tier is found by its id", () => {
		expect(PLUS_TIERS.map((t) => tierById(t.id))).toEqual([...PLUS_TIERS]);
	});

	test("no tier before the first full month", () => {
		expect(plusTierFor(0)).toBeNull();
		expect(plusTierFor(0.9)).toBeNull();
		expect(plusTierFor(-3)).toBeNull();
		expect(plusTierFor(Number.NaN)).toBeNull();
	});

	test("each milestone lands exactly on its month", () => {
		expect(plusTierFor(1)?.id).toBe("steel");
		expect(plusTierFor(2)?.id).toBe("steel");
		expect(plusTierFor(3)?.id).toBe("bronze");
		expect(plusTierFor(11)?.id).toBe("silver");
		expect(plusTierFor(12)?.id).toBe("gold");
		expect(plusTierFor(59)?.id).toBe("obsidian");
		expect(plusTierFor(60)?.id).toBe("titan");
		expect(plusTierFor(400)?.id).toBe("titan");
	});
});
