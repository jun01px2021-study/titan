// Wear of a weapon kept from an MvM robot or giant robot (#1599): how much
// durability its inventory copy has left. The game server wears it down and
// reports it (`items.weapon.wear`); only a kit (./weapon-kits, #1658) puts the
// copy's number up again, and never one that broke. A weapon that breaks in
// game stays in the inventory as Broken for good: it is the only one with 0
// left. A Legend's weapon never wears. One with random stats (#1838, `find` and
// `chest`) wears like a robot's.
//
// The numbers and names match titan-robotweapons/pure.sp.
import { z } from "zod";

/** Durability of a fresh weapon, by where it came from. A source not listed never wears. */
export const WEAPON_DURABILITY: Readonly<Record<string, number>> = {
	chest: 400,
	find: 400,
	giant: 900,
	robot: 400,
};

export const weaponWearSchema = z.object({
	/** Durability left; 0 only for a broken weapon. */
	left: z.number().int().min(0),
	max: z.number().int().min(1),
	/** TF2's wear name ("Field-Tested"), or "Broken". */
	name: z.string(),
	/** 0 to 100; a weapon with any durability left shows at least 1. */
	percent: z.number().int().min(0).max(100),
});
export type WeaponWear = z.infer<typeof weaponWearSchema>;

/** Durability left as a whole percentage. */
export function weaponWearPercent(left: number, max: number): number {
	if (max <= 0 || left <= 0) {
		return 0;
	}
	return left >= max ? 100 : Math.max(1, Math.floor((left * 100) / max));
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
	const left = Math.min(max, Math.max(0, weapon.durability ?? max));
	const percent = weaponWearPercent(left, max);
	return { left, max, name: weaponWearName(percent), percent };
}
