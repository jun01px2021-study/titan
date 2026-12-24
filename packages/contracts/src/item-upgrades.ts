// Item upgrades, the one rule table: trade up (#342), enchant (#298) and
// combine (#265). Every number players see comes from here, and the server uses
// the same ones. No zod: the shapes of the answers are in ./item-upgrade-schema.
//
// - Trade up: TRADE_UP_COUNT items of one rarity make one random item of the
//   next. It is a recipe of the Blueprints page (./blueprints).
// - Enchant: one copy goes up one rarity for credits, or stays as it was.
// - Combine: duplicates of an item give one copy XP, on the ladder it also
//   climbs while it is equipped (./item-xp).
//
// All three stop below Holy: Holy, Divine, Grand and Sacred belong to Chemistry
// Sets, and Titanium is given by staff only.
import { ITEM_MAX_LEVEL, itemXpForLevel } from "./item-xp";

/** The rarities an upgrade starts from or ends at, least to most rare. */
export const UPGRADE_QUALITIES = [
	"Common",
	"Uncommon",
	"Rare",
	"Epic",
	"Legendary",
	"Mythic",
] as const;
export type UpgradeQuality = (typeof UPGRADE_QUALITIES)[number];

export const isUpgradeQuality = (
	quality: string | null | undefined
): quality is UpgradeQuality =>
	(UPGRADE_QUALITIES as readonly string[]).includes(quality ?? "");

/* -------------------------------- trade up -------------------------------- */

/** Items one trade-up takes. */
export const TRADE_UP_COUNT = 10;

export interface TradeUpStep {
	from: UpgradeQuality;
	/** Its recipe: the last part of the page's address. */
	id: string;
	to: UpgradeQuality;
}

/** It stops at Legendary, the best a chest gives. */
export const TRADE_UP_STEPS: readonly TradeUpStep[] = [
	{ from: "Common", id: "trade-up-common", to: "Uncommon" },
	{ from: "Uncommon", id: "trade-up-uncommon", to: "Rare" },
	{ from: "Rare", id: "trade-up-rare", to: "Epic" },
	{ from: "Epic", id: "trade-up-epic", to: "Legendary" },
];

export const tradeUpName = ({ from, to }: TradeUpStep): string =>
	`Trade up ${from} to ${to}`;

/** The trade-up that takes items of this rarity. */
export const tradeUpFrom = (
	quality: string | null | undefined
): TradeUpStep | undefined =>
	TRADE_UP_STEPS.find(({ from }) => from === quality);

/**
 * Credits (cents) a trade-up costs: what the result is worth on average, less
 * what went in. So cheap items never turn into dear ones for nothing.
 */
export const tradeUpFee = (
	average: number,
	inputs: readonly { worth?: number }[]
): number =>
	Math.max(
		0,
		Math.ceil(average) -
			inputs.reduce((sum, { worth }) => sum + (worth ?? 0), 0)
	);

/* --------------------------------- enchant -------------------------------- */

export interface EnchantStep {
	/** Chance that it works, in percent. */
	chance: number;
	/** Credits (cents) of one try. */
	cost: number;
	to: UpgradeQuality;
}

export const ENCHANT_STEPS: Readonly<
	Record<Exclude<UpgradeQuality, "Mythic">, EnchantStep>
> = {
	Common: { chance: 90, cost: 1000, to: "Uncommon" },
	Epic: { chance: 45, cost: 40_000, to: "Legendary" },
	Legendary: { chance: 30, cost: 100_000, to: "Mythic" },
	Rare: { chance: 60, cost: 15_000, to: "Epic" },
	Uncommon: { chance: 75, cost: 4000, to: "Rare" },
};

/** The step up from a rarity; undefined at Mythic and for every other rarity. */
export const enchantStep = (
	quality: string | null | undefined
): EnchantStep | undefined =>
	isUpgradeQuality(quality) && quality !== "Mythic"
		? ENCHANT_STEPS[quality]
		: undefined;

/**
 * Credits (cents) of one try: the step's price, or what the copy gains in shop
 * price when that is more. A try then never costs less than it can bring.
 */
export const enchantCost = (
	step: EnchantStep,
	{ next, now }: { next: number; now: number }
): number => Math.max(step.cost, next - now);

/* --------------------------------- combine -------------------------------- */

/** Most duplicates that go in at once. */
export const COMBINE_MAX = 50;

/** XP of one duplicate, by rarity. */
const COMBINE_XP: Readonly<Record<UpgradeQuality, number>> = {
	Common: 900,
	Epic: 2700,
	Legendary: 3600,
	Mythic: 5400,
	Rare: 1800,
	Uncommon: 1200,
};

/** Part of the XP in a duplicate's own level that goes over, in percent. */
export const COMBINE_KEPT_PERCENT = 5;

interface LevelCopy {
	level?: number | null;
	/** XP inside the level. */
	xp?: number | null;
}

/** All XP in a copy's level: every level below it, and its progress. */
const totalXp = ({ level, xp }: LevelCopy): number => {
	const top = Math.min(level ?? 1, ITEM_MAX_LEVEL);
	let total = xp ?? 0;
	for (let at = 1; at < top; at += 1) {
		total += itemXpForLevel(at);
	}
	return total;
};

/** The XP a duplicate gives: its rarity's, and part of its own level's. */
export const combineXp = (quality: string, copy: LevelCopy): number =>
	(isUpgradeQuality(quality) ? COMBINE_XP[quality] : COMBINE_XP.Mythic) +
	Math.floor((totalXp(copy) * COMBINE_KEPT_PERCENT) / 100);

export { ITEM_MAX_LEVEL } from "./item-xp";
