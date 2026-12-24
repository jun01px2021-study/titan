import { describe, expect, test } from "bun:test";

import {
	COMBINE_KEPT_PERCENT,
	COMBINE_MAX,
	combineXp,
	ENCHANT_STEPS,
	enchantCost,
	enchantStep,
	ITEM_MAX_LEVEL,
	isUpgradeQuality,
	TRADE_UP_STEPS,
	tradeUpFee,
	tradeUpFrom,
	UPGRADE_QUALITIES,
} from "./item-upgrades";
import { addItemXp, itemXpForLevel } from "./item-xp";
import { CRAFTED_QUALITIES, STAFF_QUALITIES } from "./items";

const rank = (quality: string) =>
	(UPGRADE_QUALITIES as readonly string[]).indexOf(quality);

describe("the rarities", () => {
	test("none that a Chemistry Set or staff gives", () => {
		for (const quality of [...CRAFTED_QUALITIES, ...STAFF_QUALITIES]) {
			expect(isUpgradeQuality(quality)).toBe(false);
			expect(enchantStep(quality)).toBeUndefined();
			expect(tradeUpFrom(quality)).toBeUndefined();
		}
	});

	test("every step goes up by exactly one", () => {
		for (const { from, to } of TRADE_UP_STEPS) {
			expect(rank(to)).toBe(rank(from) + 1);
		}
		for (const [from, { to }] of Object.entries(ENCHANT_STEPS)) {
			expect(rank(to)).toBe(rank(from) + 1);
		}
	});

	test("enchanting ends at Mythic and trading up at Legendary", () => {
		expect(enchantStep("Legendary")?.to).toBe("Mythic");
		expect(enchantStep("Mythic")).toBeUndefined();
		expect(tradeUpFrom("Epic")?.to).toBe("Legendary");
		expect(tradeUpFrom("Legendary")).toBeUndefined();
	});
});

describe("the price of a trade-up", () => {
	test("tops up what goes in to what comes out on average", () => {
		expect(tradeUpFee(5000, [{ worth: 1000 }, { worth: 500 }])).toBe(3500);
		expect(tradeUpFee(5000, [{}, {}])).toBe(5000);
	});

	test("is nothing when the items are worth as much, never less", () => {
		expect(tradeUpFee(5000, [{ worth: 5000 }])).toBe(0);
		expect(tradeUpFee(5000, [{ worth: 9000 }])).toBe(0);
	});
});

describe("the price of a try", () => {
	test("each rarity costs more and works less often", () => {
		const steps = UPGRADE_QUALITIES.flatMap((quality) => {
			const step = enchantStep(quality);
			return step ? [step] : [];
		});
		for (const [at, step] of steps.slice(1).entries()) {
			expect(step.cost).toBeGreaterThan(steps[at]?.cost ?? 0);
			expect(step.chance).toBeLessThan(steps[at]?.chance ?? 0);
		}
	});

	test("is never below what the item can gain in shop price", () => {
		const step = ENCHANT_STEPS.Common;
		expect(enchantCost(step, { now: 0, next: 0 })).toBe(step.cost);
		expect(enchantCost(step, { now: 500, next: 90_500 })).toBe(90_000);
	});
});

describe("the XP of a duplicate", () => {
	test("a rarer one gives more", () => {
		const gives = UPGRADE_QUALITIES.map((quality) => combineXp(quality, {}));
		expect([...gives].sort((a, b) => a - b)).toEqual(gives);
		expect(new Set(gives).size).toBe(gives.length);
	});

	test("two Common duplicates are the first level", () => {
		const xp = 2 * combineXp("Common", { level: 1, xp: 0 });
		expect(addItemXp({ level: 1, xp: 0 }, xp)).toEqual({ level: 2, xp: 0 });
	});

	test("part of its own level goes over, never all of it", () => {
		const own = itemXpForLevel(1) + itemXpForLevel(2) + 100;
		const plain = combineXp("Rare", {});
		expect(combineXp("Rare", { level: 3, xp: 100 })).toBe(
			plain + Math.floor((own * COMBINE_KEPT_PERCENT) / 100)
		);
	});

	test("one full pick of the rarest does not reach the top from nothing", () => {
		const xp = COMBINE_MAX * combineXp("Mythic", {});
		expect(addItemXp({ level: 1, xp: 0 }, xp).level).toBeLessThan(
			ITEM_MAX_LEVEL
		);
	});
});
