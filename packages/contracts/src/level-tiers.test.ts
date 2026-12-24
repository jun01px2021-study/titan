import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { LEVEL_TIERS, tierOfLevel, tierOfXp } from "./level-tiers";

const INC = join(
	import.meta.dir,
	"../../../game/tf/addons/sourcemod/scripting/include/titan/level-curve.inc"
);

describe("career level tiers (#134)", () => {
	test("each tier starts where the one before it ends", () => {
		for (const [i, tier] of LEVEL_TIERS.slice(1).entries()) {
			const before = LEVEL_TIERS[i];
			if (!before) {
				throw new Error("a tier has none before it");
			}
			const levels = tier.level - before.level;
			expect(tier.xp).toBe(before.xp + levels * before.perLevel);
			expect(tier.perLevel).toBeGreaterThan(before.perLevel);
		}
	});

	test("a tier starts on its first XP and its first level", () => {
		expect(tierOfXp(0).perLevel).toBe(20_000);
		expect(tierOfXp(199_524_999).perLevel).toBe(20_000);
		expect(tierOfXp(199_525_000).perLevel).toBe(40_000);
		expect(tierOfXp(2_000_000_000).perLevel).toBe(200_000);
		expect(tierOfLevel(9999).perLevel).toBe(20_000);
		expect(tierOfLevel(10_000).perLevel).toBe(40_000);
		expect(tierOfLevel(20_000).perLevel).toBe(200_000);
	});

	test("the game has the same table", () => {
		const source = readFileSync(INC, "utf8");
		const rows = [...source.matchAll(/^\t\{ (\d+), (\d+), (\d+) \}/gm)];
		expect(rows.map((row) => row.slice(1).map(Number))).toEqual(
			LEVEL_TIERS.map((tier) => [tier.level, tier.xp, tier.perLevel])
		);
	});
});
