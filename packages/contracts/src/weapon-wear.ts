// Wear of a weapon kept from an MvM robot or giant robot (#1599): how much
// durability its inventory copy has left. The game server wears it down and
// reports it (`items.weapon.wear`); only a kit (./weapon-kits, #1658) puts the
// copy's number up again, one of them over full (#1844), and never one that
// broke. A weapon that breaks in
// game stays in the inventory as Broken for good: it is the only one with 0
// left. A Legend's weapon never wears. One with random stats (#1838, `find` and
// `chest`) wears like a robot's.
//
// The numbers and names match titan-robotweapons/pure.sp. No zod here: the
// item tile of every page reads this file. The schema is ./weapon-wear-schema.
import { mostDurability, type RepairOutcome } from "./weapon-kits";

/** Durability of a fresh weapon, by where it came from. A source not listed never wears. */
export const WEAPON_DURABILITY: Readonly<Record<string, number>> = {
	chest: 400,
	find: 400,
	giant: 900,
	robot: 400,
};

export interface WeaponWear {
	/** Durability left; 0 only for a broken weapon, over `max` for a reinforced one. */
	left: number;
	/** Full durability. */
	max: number;
	/** TF2's wear name ("Field-Tested"), "Broken" or "Reinforced". */
	name: string;
	/** 0 to 200; a weapon with any durability left shows at least 1. */
	percent: number;
}

/** What one used Weapon Repair Kit did to a weapon. */
export interface WeaponRepair {
	after: WeaponWear;
	before: WeaponWear;
	outcome: RepairOutcome;
}

/** Durability left as a whole percentage; over 100 for a reinforced weapon. */
export function weaponWearPercent(left: number, max: number): number {
	if (max <= 0 || left <= 0) {
		return 0;
	}
	return Math.max(1, Math.floor((left * 100) / max));
}

/** TF2's wear name for a percentage; nothing left is "Broken". */
export function weaponWearName(percent: number): string {
	if (percent <= 0) {
		return "Broken";
	}
	if (percent > 80) {
		return "Factory New";
	}
	if (percent > 60) {
		return "Minimal Wear";
	}
	if (percent > 40) {
		return "Field-Tested";
	}
	return percent > 20 ? "Well-Worn" : "Battle Scarred";
}

/**
 * The wear of a stored weapon, or null for one that never wears. A copy kept
 * before wear was saved has no numbers yet: it is at full durability.
 */
export function weaponWear(weapon: {
	durability?: number | null;
	maxDurability?: number | null;
	source: string;
}): WeaponWear | null {
	const fresh = WEAPON_DURABILITY[weapon.source];
	if (!fresh) {
		return null;
	}
	const max = weapon.maxDurability ?? fresh;
	const left = Math.min(
		mostDurability(max),
		Math.max(0, weapon.durability ?? max)
	);
	const percent = weaponWearPercent(left, max);
	const name = left > max ? "Reinforced" : weaponWearName(percent);
	return { left, max, name, percent };
}

/** More durability than a fresh one has (#1844)? */
export const isReinforced = ({ left, max }: WeaponWear): boolean => left > max;

/** Worn out in game: it stays in the inventory, and nothing can be done with it. */
export const isBrokenWear = (wear: WeaponWear | null | undefined): boolean =>
	Boolean(wear && wear.left <= 0);

/** The inventory's filter by it: without broken weapons, or only them. */
export const BROKEN_FILTERS = ["hide", "only"] as const;
export type BrokenFilter = (typeof BROKEN_FILTERS)[number];

/** The wear in words: "Field-Tested, 212 of 400", "Reinforced · 150%" or "Broken". */
export function wearWords(wear: WeaponWear): string {
	if (isBrokenWear(wear)) {
		return weaponWearName(0);
	}
	return isReinforced(wear)
		? `${wear.name} · ${wear.percent}%`
		: `${wear.name}, ${wear.left} of ${wear.max}`;
}

/** The wear in short, for a picker's tile: "53% left", "Reinforced · 150%" or "Broken". */
export const wearShort = (wear: WeaponWear): string =>
	isReinforced(wear) || isBrokenWear(wear)
		? wearWords(wear)
		: `${wear.percent}% left`;
