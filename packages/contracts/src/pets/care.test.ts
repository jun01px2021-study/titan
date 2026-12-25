import { describe, expect, test } from "bun:test";

import {
	bestPetFood,
	PET_FOOD_KEYS,
	PET_FOOD_MAX,
	PET_FOODS,
	type PetFoodKey,
	petFoodAfterMeal,
	petMealFill,
} from "./care";

const held = (...keys: PetFoodKey[]) =>
	keys.map((key) => ({ count: 1, fill: PET_FOODS[key].fill, key }));
const best = (
	food: number,
	favourite: PetFoodKey,
	stocks: Parameters<typeof bestPetFood>[2]
) => bestPetFood(food, favourite, stocks)?.key ?? null;

describe("the food for one tap (#2049)", () => {
	test("the favourite comes first, also when it wastes some", () => {
		expect(best(10, "bread", held("steak", "bread"))).toBe("bread");
		expect(best(90, "steak", held("bread", "steak"))).toBe("steak");
	});

	test("without the favourite, the one that wastes least", () => {
		const all = held("bread", "robo_sandvich", "sandvich", "steak");
		// 75 fits a pet at 25 just right.
		expect(best(25, "banana", all)).toBe("steak");
		// 50 fits at 40, 75 does not.
		expect(best(40, "banana", all)).toBe("sandvich");
		// Nothing fits at 90: bread wastes 10.
		expect(best(90, "banana", all)).toBe("bread");
	});

	test("a food that ran out is not picked", () => {
		const [bread] = held("bread");
		const none = {
			count: 0,
			fill: PET_FOODS.steak.fill,
			key: "steak",
		} as const;
		expect(best(10, "steak", [none, ...(bread ? [bread] : [])])).toBe("bread");
		expect(best(10, "steak", [none])).toBeNull();
		expect(best(10, "steak", [])).toBeNull();
	});

	test("a full pet gets nothing", () => {
		expect(best(100, "bread", held("bread"))).toBeNull();
	});

	test("the shown fill is what the meal does", () => {
		for (const key of PET_FOOD_KEYS) {
			for (const favourite of [key, key === "bread" ? "steak" : "bread"]) {
				expect(petFoodAfterMeal(0, key, favourite as PetFoodKey)).toBe(
					Math.min(
						PET_FOOD_MAX,
						petMealFill(PET_FOODS[key].fill, favourite === key)
					)
				);
			}
		}
	});
});
