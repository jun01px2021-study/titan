// What pets eat and how hungry they are (#1608). `food` on a copy goes from
// 0 to 100 and only drops while the pet is worn and its owner plays. A pet
// never dies and never loses anything else.

/** A full pet. */
export const PET_FOOD_MAX = 100;

/** Minutes of play a full pet lasts: 8 hours. */
export const PET_FULL_MINUTES = 480;

/** Above this a pet is fed. */
export const PET_FED_ABOVE = 50;

/** Fed: the whole perk. Hungry: half of it. Starving: none. */
export const PET_HUNGER = ["fed", "hungry", "starving"] as const;
export type PetHunger = (typeof PET_HUNGER)[number];

/** How full a stored `food` counts as: a whole number, 0 only when it is empty. */
export const shownPetFood = (food: number): number =>
	Number.isFinite(food)
		? Math.min(PET_FOOD_MAX, Math.max(0, Math.ceil(food)))
		: 0;

/** Fed above 50, hungry from 1 to 50, starving at 0. */
export function petHunger(food: number): PetHunger {
	const shown = shownPetFood(food);
	if (shown > PET_FED_ABOVE) {
		return "fed";
	}
	return shown > 0 ? "hungry" : "starving";
}

/** What is left of `food` after `minutes` of play with the pet. */
export function petFoodAfter(food: number, minutes: number): number {
	const eaten = (Math.max(0, minutes) * PET_FOOD_MAX) / PET_FULL_MINUTES;
	return Math.max(0, Math.min(PET_FOOD_MAX, food) - eaten);
}

export interface PetFood {
	/** How much it fills. */
	fill: number;
	name: string;
}

/**
 * Every food by its key: what `items.pet.feed` names, what `favourite_food` in
 * pets.cfg holds and the end of the item's `function` (petFoodFunction). Keys
 * never change.
 */
export const PET_FOODS = {
	banana: { fill: 25, name: "Second Banana" },
	bread: { fill: 20, name: "Bread" },
	dalokohs: { fill: 30, name: "Dalokohs Bar" },
	fishcake: { fill: 35, name: "Fishcake" },
	robo_sandvich: { fill: 100, name: "Robo-Sandvich" },
	sandvich: { fill: 50, name: "Sandvich" },
	steak: { fill: 75, name: "Buffalo Steak Sandvich" },
} as const satisfies Record<string, PetFood>;
export type PetFoodKey = keyof typeof PET_FOODS;

/** The keys, in alphabetical order. */
export const PET_FOOD_KEYS = Object.keys(PET_FOODS) as PetFoodKey[];

export const isPetFoodKey = (key: string): key is PetFoodKey =>
	Object.hasOwn(PET_FOODS, key);

/** A species' favourite fills this much more, in percent. */
export const PET_FAVOURITE_BONUS = 50;

const FUNCTION_PREFIX = "PetFood_";

/** The `function` of a food's catalogue item. */
export const petFoodFunction = (key: PetFoodKey): string =>
	`${FUNCTION_PREFIX}${key}`;

/** The food an item `function` stands for, or null. */
export function petFoodOf(fn: string | null | undefined): PetFoodKey | null {
	const text = (fn ?? "").trim();
	const key = text.slice(FUNCTION_PREFIX.length);
	return text.startsWith(FUNCTION_PREFIX) && isPetFoodKey(key) ? key : null;
}

/** A pet that takes no more food: a meal is refused and the food is kept. */
export const isPetFull = (food: number): boolean =>
	shownPetFood(food) >= PET_FOOD_MAX;

/** How much one meal of `fill` fills a pet, in percent. */
export const petMealFill = (fill: number, favourite: boolean): number =>
	favourite ? (fill * (100 + PET_FAVOURITE_BONUS)) / 100 : fill;

/** Some food a player has. */
interface HeldFood {
	count: number;
	fill: number;
	key: PetFoodKey;
}

/**
 * The food for one tap (#2049): the favourite when there is some, else the one
 * that wastes least on a pet this full; of equals the one that fills more.
 * Null for a full pet, and with no food.
 */
export function bestPetFood<Food extends HeldFood>(
	food: number,
	favourite: PetFoodKey,
	held: readonly Food[]
): Food | null {
	if (isPetFull(food)) {
		return null;
	}
	const left = held.filter(({ count }) => count > 0);
	const waste = ({ fill }: Food) =>
		Math.max(0, Math.max(0, food) + fill - PET_FOOD_MAX);
	const [best] = [...left].sort(
		(a, b) => waste(a) - waste(b) || b.fill - a.fill
	);
	return left.find(({ key }) => key === favourite) ?? best ?? null;
}

/** `food` after one meal, or null when the pet is full. */
export function petFoodAfterMeal(
	food: number,
	meal: PetFoodKey,
	favourite: PetFoodKey
): number | null {
	if (isPetFull(food)) {
		return null;
	}
	const fill = petMealFill(PET_FOODS[meal].fill, meal === favourite);
	return Math.min(PET_FOOD_MAX, Math.max(0, food) + fill);
}
