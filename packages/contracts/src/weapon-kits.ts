// Weapon kits: used up on one custom weapon to give it durability. A Repair Kit
// (#1658) gives a worn one durability back, and the server rolls how much. A
// Reinforcement Kit (#1844) puts one at full durability over it, and never
// fails. A weapon is never damaged by a kit.
//
// THE one list of every number: the chances, what each result gives, the limit
// and how many weapons make a kit. The site shows these, the server rolls and
// crafts with these. Pure data and functions, no imports and no zod.

export const WEAPON_KIT_KINDS = ["repair", "reinforce"] as const;
export type WeaponKitKind = (typeof WEAPON_KIT_KINDS)[number];

export interface WeaponKitDef {
	/** How many custom weapons are crafted into one kit, with its blueprint (./blueprint-items). */
	craftedFrom: number;
	/** `StoreItem.function` of the kit. */
	function: string;
	/** `legacyId` of the kit's definition. */
	legacyId: number;
	/** `StoreItem.type` of the kit, also its name. */
	type: string;
}

export const WEAPON_KITS: Readonly<Record<WeaponKitKind, WeaponKitDef>> = {
	reinforce: {
		craftedFrom: 5,
		function: "weapon-reinforce",
		legacyId: 4039,
		type: "Weapon Reinforcement Kit",
	},
	repair: {
		craftedFrom: 3,
		function: "weapon-repair",
		legacyId: 4038,
		type: "Weapon Repair Kit",
	},
};

/** Which kit an item type is, or null when it is none. */
export const weaponKitKind = (
	type: string | null | undefined
): WeaponKitKind | null =>
	WEAPON_KIT_KINDS.find((kind) => WEAPON_KITS[kind].type === type) ?? null;

/** What a Weapon Repair Kit can do, best first. */
export const REPAIR_OUTCOMES = [
	"masterwork",
	"success",
	"poor",
	"failed",
] as const;
export type RepairOutcome = (typeof REPAIR_OUTCOMES)[number];

/** What each outcome is called, and how much of the full durability it gives back. */
export const REPAIR_RESULTS: Readonly<
	Record<RepairOutcome, { label: string; percent: number }>
> = {
	failed: { label: "Failed", percent: 0 },
	masterwork: { label: "Masterwork", percent: 100 },
	poor: { label: "Poor repair", percent: 20 },
	success: { label: "Success", percent: 50 },
};

/** The chances in percent; they add up to 100. */
const REPAIR_CHANCES: Readonly<Record<RepairOutcome, number>> = {
	failed: 15,
	masterwork: 10,
	poor: 20,
	success: 55,
};

/** A better weapon fails more often. The extra is taken from Success. */
const REPAIR_FAIL_CHANCE: Readonly<Record<string, number>> = {
	Exotic: 35,
	Mythic: 25,
};

export interface RepairChance {
	/** In percent. */
	chance: number;
	outcome: RepairOutcome;
}

/** The chances of a repair of a weapon of this rarity, best outcome first. */
export function repairChances(rarity: string): RepairChance[] {
	const failed = REPAIR_FAIL_CHANCE[rarity] ?? REPAIR_CHANCES.failed;
	const chances = {
		...REPAIR_CHANCES,
		failed,
		success: REPAIR_CHANCES.success - (failed - REPAIR_CHANCES.failed),
	};
	return REPAIR_OUTCOMES.map((outcome) => ({
		chance: chances[outcome],
		outcome,
	}));
}

/**
 * The durability after a repair that gave back `outcome`. A repair fills up to
 * `max` and never lowers a weapon.
 */
export function repairedDurability(
	left: number,
	max: number,
	outcome: RepairOutcome
): number {
	const added = Math.round((max * REPAIR_RESULTS[outcome].percent) / 100);
	return Math.max(left, Math.min(max, left + added));
}

/** How much of the full durability a Weapon Reinforcement Kit adds, in percent. */
export const REINFORCE_PERCENT = 50;

/** The most durability a weapon can have, in percent of a full one. The plugin has it too (titan-robotweapons/pure.sp). */
export const DURABILITY_LIMIT_PERCENT = 200;

/** The most durability a weapon can have that has `max` when it is full. */
export const mostDurability = (max: number): number =>
	Math.floor((max * DURABILITY_LIMIT_PERCENT) / 100);

/**
 * The durability after a Weapon Reinforcement Kit, or null when the kit can not
 * be used: the weapon is worn, or it would go over the limit.
 */
export function reinforcedDurability(left: number, max: number): number | null {
	const after = left + Math.floor((max * REINFORCE_PERCENT) / 100);
	return left < max || after > mostDurability(max) ? null : after;
}
