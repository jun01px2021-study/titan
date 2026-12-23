// How good a custom weapon is, as a rarity (#1656): one score of its own stats
// next to the normal weapon. The game decides it when the weapon drops
// (include/titan/weapon-rarity.inc) and sends it with the pickup; this is the
// same table for weapons kept before that, and for a plugin that sends none.
// weapon-rarity.test.ts compares the two. Pure: no database.
import { type ItemQuality, normalizeQuality } from "@hype/contracts/items";

/** `up`: times better when higher, 1 is normal. `down`: when lower. `add`: 0 is normal. `on`: it has it or not. */
type Counts = "add" | "down" | "on" | "up";

/** Attribute id, how it counts, its weight in tenths. What is not here (looks, sounds) counts nothing. */
export const WEAPON_STAT_WEIGHTS: readonly (readonly [
	id: number,
	counts: Counts,
	tenths: number,
])[] = [
	// damage, time between shots, more bullets
	[1, "up", 100],
	[2, "up", 100],
	[476, "up", 100],
	[5, "down", 100],
	[6, "down", 100],
	[394, "down", 100],
	[396, "down", 100],
	[45, "up", 100],
	// clip and reload
	[3, "up", 50],
	[4, "up", 50],
	[335, "up", 50],
	[424, "up", 50],
	[440, "add", 40],
	[96, "down", 50],
	[97, "down", 50],
	[318, "down", 50],
	// blast, projectiles, spread
	[99, "up", 40],
	[100, "up", 40],
	[103, "up", 20],
	[104, "up", 20],
	[101, "up", 20],
	[102, "up", 20],
	[36, "down", 20],
	[106, "down", 20],
	[411, "add", -10],
	// healing, ammo, banner and bow charge
	[7, "up", 50],
	[8, "up", 50],
	[9, "up", 40],
	[10, "up", 40],
	[314, "add", 10],
	[37, "up", 15],
	[76, "up", 15],
	[77, "up", 15],
	[78, "up", 15],
	[79, "up", 15],
	[278, "down", 40],
	[41, "up", 40],
	// fire, melee reach, minigun spin-up
	[71, "up", 20],
	[72, "up", 20],
	[73, "up", 10],
	[74, "up", 10],
	[264, "up", 20],
	[86, "down", 10],
	[87, "down", 10],
	// health on a hit or a kill
	[16, "add", 10],
	[110, "add", 10],
	[741, "add", 10],
	[180, "add", 5],
	[220, "on", 20],
	// special effects
	[31, "add", 20],
	[149, "add", 20],
	[182, "add", 10],
	[32, "on", 20],
	[208, "on", 30],
	[218, "on", 30],
	[266, "on", 30],
	[389, "on", 30],
	[397, "add", 20],
	[323, "add", 20],
	[488, "add", 20],
	[362, "on", 30],
	[408, "on", 30],
	// drawbacks
	[204, "on", -30],
	[138, "up", 10],
	[356, "on", -20],
	[869, "on", -30],
];

/** The score a weapon needs for each rarity, best first; less is Common. */
export const WEAPON_RARITY_SCORES = [
	["Legendary", 30],
	["Epic", 15],
	["Rare", 8],
	["Uncommon", 3],
] as const satisfies readonly (readonly [ItemQuality, number])[];

/** Twice as good adds a stat's weight once, eight times as good three times, and no stat adds more. */
const MAX_STEPS = 3;

const WEIGHTS = new Map(
	WEAPON_STAT_WEIGHTS.map(([id, counts, tenths]) => [
		id,
		{ counts, weight: tenths / 10 },
	])
);

/** How many times one stat's weight counts, -MAX_STEPS to MAX_STEPS. */
function steps(counts: Counts, value: number): number {
	if (counts === "on") {
		return value > 0 ? 1 : 0;
	}
	if (counts === "add") {
		return Math.min(Math.log2(1 + Math.max(value, 0)), MAX_STEPS);
	}
	const up =
		value > 0
			? Math.max(-MAX_STEPS, Math.min(Math.log2(value), MAX_STEPS))
			: -MAX_STEPS;
	return counts === "up" ? up : -up;
}

interface WeaponStat {
	id: number;
	value: number;
}

/** How good these stats are next to the normal weapon: 0 is as good, below is worse. */
export function weaponScore(attrs: readonly WeaponStat[]): number {
	let score = 0;
	for (const { id, value } of attrs) {
		const stat = WEIGHTS.get(id);
		score += stat ? stat.weight * steps(stat.counts, value) : 0;
	}
	return score;
}

/** What the rarity is read from: a kept weapon, sent or stored. */
export interface RatedWeapon {
	attrs?: readonly WeaponStat[] | null;
	rarity?: string | null;
	source: string;
	tier?: string | null;
}

/**
 * The rarity of a kept weapon: the one decided when it dropped, else its
 * tier's, else by its stats. A Legend's weapon is never below Legendary.
 */
export function weaponRarity(weapon: RatedWeapon): ItemQuality {
	const decided = normalizeQuality(weapon.rarity);
	if (decided) {
		return decided;
	}
	if (weapon.tier === "mythic") {
		return "Mythic";
	}
	if (weapon.tier === "exotic") {
		return "Exotic";
	}
	if (weapon.source === "legend") {
		return "Legendary";
	}
	const score = weaponScore(weapon.attrs ?? []);
	return (
		WEAPON_RARITY_SCORES.find(([, least]) => score >= least)?.[0] ?? "Common"
	);
}
