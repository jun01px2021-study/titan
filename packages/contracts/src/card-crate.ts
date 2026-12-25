// What a crafted trading card set gives (titantf/titan#2038): one supply crate
// whose rewards follow from the set's size, for Craft, Auto craft, the in-game
// menu, the item pages and the docs. A new series needs no entry here.
import type { ItemQuality } from "./items";

/** The rewards of one rarity in a supply crate. */
export interface CrateRewards {
	/** Copies one reward gives: `min` to `max`. */
	max: number;
	min: number;
	rarity: ItemQuality;
	/** How many rewards of this rarity, each a random item. */
	rewards: number;
}

/** The crate of a set of BASE_CARDS cards or fewer, lowest rarity first. */
const BASE: readonly (CrateRewards & { grows: boolean })[] = [
	{ grows: false, max: 6, min: 1, rarity: "Uncommon", rewards: 3 },
	{ grows: false, max: 4, min: 1, rarity: "Rare", rewards: 3 },
	{ grows: true, max: 2, min: 1, rarity: "Epic", rewards: 3 },
	{ grows: true, max: 1, min: 1, rarity: "Legendary", rewards: 1 },
];
const BASE_CARDS = 9;

/** This many card drops more give one more reward of each rarity that grows. */
export const DROPS_PER_STEP = 15;

/**
 * Cards of a set a player finds on average until every one is there, with the
 * duplicates on the way: 25 for 9 cards, 298 for 63.
 */
export function cardsToFind(cards: number): number {
	let found = 0;
	for (let missing = cards; missing > 0; missing -= 1) {
		found += cards / missing;
	}
	return found;
}

/** The supply crate of a set of `cards` cards, lowest rarity first. */
export function cardCrate(cards: number): CrateRewards[] {
	const more = cardsToFind(cards) - cardsToFind(BASE_CARDS);
	const steps = Math.max(0, Math.round(more / DROPS_PER_STEP));
	return BASE.map(({ grows, rewards, ...rest }) => ({
		...rest,
		rewards: rewards + (grows ? steps : 0),
	}));
}

/** How many rewards the crate of a set of `cards` cards holds. */
export const crateSize = (cards: number): number =>
	cardCrate(cards).reduce((sum, { rewards }) => sum + rewards, 0);

/** "10 random rewards: 1 Legendary, 3 Epic, 3 Rare and 3 Uncommon". */
export function crateText(cards: number): string {
	const parts = cardCrate(cards)
		.toReversed()
		.map(({ rarity, rewards }) => `${rewards} ${rarity}`);
	const last = parts.pop();
	return `${crateSize(cards)} random rewards: ${parts.join(", ")} and ${last}`;
}
