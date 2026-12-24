// The stats a random weapon can have (#1838): the approved list, with the kinds
// of weapon each one works on and the range it is rolled in.
//
// - Only TF2's own attributes with a wording in ../tf2-attributes.json, so the
//   game and the website show the same line.
// - A range stays inside what a weapon may do against players (#1648,
//   titan-robotweapons/pvp-rules.sp), so a rolled number is the real one in
//   every mode. Nothing here changes projectiles, spawns things or adds
//   entities, which is what can bring a server down.
// - `worst` to `best` is the direction that helps the player, for bad stats
//   too: their best is the smallest drawback.
// - Stats of one `group` change the same thing. A weapon has one of a group at
//   most, and none of a group its TF2 weapon already has (./pool): a second
//   value would replace the weapon's own.
// Pure: no database.

import {
	BLAST,
	BULLETS,
	CLIP,
	CLOSE,
	DAMAGE,
	FIRE_RATE,
	NOT_MEDIGUN,
	SCOPED,
	SIEGE,
	SLOW_HITS,
	WEAPON_KINDS,
	type WeaponKind,
	WORN,
} from "./weapon-kinds";

/**
 * How a value is rolled: `percent` in steps of 0.01 (1.1 is +10%), `whole` in
 * whole numbers, `on` is there or not.
 */
type Unit = "on" | "percent" | "whole";

export interface RollStat {
	best: number;
	/** Another range for some kinds. */
	byKind?: Partial<Record<WeaponKind, { best: number; worst: number }>>;
	good: boolean;
	group: string;
	/** TF2 attribute definition index. */
	id: number;
	/** Names the stat in the settings (`ranges`). Never change one. */
	key: string;
	kinds: readonly WeaponKind[];
	/** "of Might": behind the weapon's name. */
	of: string;
	/** The rare effect only an Exotic weapon has. */
	special: boolean;
	unit: Unit;
	/** "Rapid": in front of the weapon's name. */
	word: string;
	worst: number;
}

/** Attributes that change the same thing, by group. */
export const STAT_GROUPS: Readonly<Record<string, readonly number[]>> = {
	accuracy: [36, 106, 411],
	aimSpeed: [75, 183],
	ammoPrimary: [37, 76, 77],
	ammoSecondary: [25, 78, 79],
	blast: [99, 100],
	blastResist: [64, 65],
	bleed: [149],
	buildings: [137, 138, 775],
	bulletResist: [66, 67],
	bulletsPierce: [266, 389, 397],
	burnDamage: [71, 72],
	burnTime: [73, 74],
	charge: [41, 90, 91],
	clip: [3, 4, 335, 424, 440],
	critsOnKill: [31],
	damage: [1, 2, 45, 476],
	fireRate: [5, 6, 394, 396],
	fireResist: [60, 61],
	healOnHit: [16, 98, 110, 111, 741],
	healOnKill: [180, 220],
	healRate: [7, 8],
	ignite: [208],
	mark: [218],
	moveSpeed: [54, 107, 442, 851],
	projectileSpeed: [103, 104],
	regen: [57, 129],
	reload: [96, 97, 241, 318],
	silent: [156],
	spinUp: [86, 87],
	switchSpeed: [177, 178, 199, 547, 772, 773],
	uberRate: [9, 10],
	uberTime: [314],
};

type Range = readonly [worst: number, best: number];
type Extra = Partial<Pick<RollStat, "byKind" | "unit">>;

const stat = (
	key: string,
	id: number,
	group: string,
	[worst, best]: Range,
	kinds: readonly WeaponKind[],
	[word, of]: readonly [word: string, of: string],
	extra: Extra = {}
): RollStat => ({
	best,
	good: true,
	group,
	id,
	key,
	kinds,
	of,
	special: false,
	unit: "percent",
	word,
	worst,
	...extra,
});

/** A drawback: it never names the weapon. */
const bad = (
	key: string,
	id: number,
	group: string,
	range: Range,
	kinds: readonly WeaponKind[]
): RollStat => ({
	...stat(key, id, group, range, kinds, ["", ""]),
	good: false,
});

const special = (
	key: string,
	id: number,
	group: string,
	range: Range,
	kinds: readonly WeaponKind[],
	of: string,
	unit: Unit
): RollStat => ({
	...stat(key, id, group, range, kinds, ["", of], { unit }),
	special: true,
});

const WHOLE = { unit: "whole" } as const;

export const ROLL_STATS: readonly RollStat[] = [
	stat("damage", 2, "damage", [1.03, 1.1], DAMAGE, ["Deadly", "of Might"], {
		byKind: {
			fists: { best: 1.3, worst: 1.05 },
			minigun: { best: 1.2, worst: 1.05 },
			revolver: { best: 1.2, worst: 1.05 },
			sword: { best: 1.2, worst: 1.05 },
		},
	}),
	stat("fireRate", 6, "fireRate", [0.95, 0.8], FIRE_RATE, [
		"Rapid",
		"of Haste",
	]),
	stat("reload", 97, "reload", [0.95, 0.65], CLIP, ["Ready", "of Readiness"]),
	stat(
		"reloadSingle",
		318,
		"reload",
		[0.95, 0.7],
		[...SCOPED],
		["Ready", "of Readiness"]
	),
	stat("clip", 4, "clip", [1.25, 1.5], CLIP, ["Deep", "of Plenty"]),
	stat(
		"ammoPrimary",
		76,
		"ammoPrimary",
		[1.1, 1.5],
		[
			"bow",
			"crossbow",
			"flame",
			"grenade",
			"minigun",
			"rescue",
			"rocket",
			"scattergun",
			"sniper",
			"syringe",
		],
		["Stocked", "of Supply"]
	),
	stat(
		"ammoSecondary",
		78,
		"ammoSecondary",
		[1.1, 1.5],
		["flare", "pistol", "revolver", "smg", "sticky"],
		["Stocked", "of Supply"]
	),
	stat(
		"projectileSpeed",
		103,
		"projectileSpeed",
		[1.08, 1.4],
		["grenade", "rocket"],
		["Soaring", "of Flight"]
	),
	stat("blast", 99, "blast", [1.03, 1.15], BLAST, ["Thunderous", "of Thunder"]),
	stat(
		"accuracy",
		106,
		"accuracy",
		[0.95, 0.6],
		["minigun", "pistol", "scattergun", "shotgun", "smg"],
		["Steady", "of Precision"]
	),
	stat("switchSpeed", 178, "switchSpeed", [0.9, 0.5], WEAPON_KINDS, [
		"Nimble",
		"of Reflexes",
	]),
	stat("moveSpeed", 107, "moveSpeed", [1.02, 1.1], CLOSE, [
		"Swift",
		"of Speed",
	]),
	stat(
		"aimSpeed",
		75,
		"aimSpeed",
		[1.05, 1.25],
		["bow", "minigun", "sniper"],
		["Roaming", "of the Stalker"]
	),
	stat(
		"spinUp",
		87,
		"spinUp",
		[0.95, 0.75],
		["minigun"],
		["Eager", "of Momentum"]
	),
	stat(
		"charge",
		41,
		"charge",
		[1.05, 1.25],
		["sniper"],
		["Focused", "of Focus"]
	),
	stat(
		"burnDamage",
		71,
		"burnDamage",
		[1.05, 1.25],
		["flame", "flare"],
		["Scorching", "of Cinders"]
	),
	stat(
		"burnTime",
		73,
		"burnTime",
		[1.1, 1.5],
		["flame", "flare"],
		["Smouldering", "of Lasting Flame"]
	),
	stat(
		"healOnHitFast",
		16,
		"healOnHit",
		[1, 4],
		["pistol", "smg", "syringe"],
		["Vampiric", "of Leeching"],
		WHOLE
	),
	stat(
		"healOnHit",
		110,
		"healOnHit",
		[3, 10],
		SLOW_HITS,
		["Vampiric", "of Leeching"],
		WHOLE
	),
	stat(
		"healOnKill",
		180,
		"healOnKill",
		[10, 50],
		NOT_MEDIGUN,
		["Hungry", "of Feasting"],
		WHOLE
	),
	stat("regen", 57, "regen", [1, 3], WORN, ["Mending", "of Renewal"], WHOLE),
	stat("buildings", 137, "buildings", [1.1, 1.5], SIEGE, [
		"Wrecking",
		"of Demolition",
	]),
	stat(
		"healRate",
		8,
		"healRate",
		[1.05, 1.25],
		["medigun"],
		["Soothing", "of Care"]
	),
	stat(
		"uberRate",
		10,
		"uberRate",
		[1.05, 1.25],
		["medigun"],
		["Charged", "of Devotion"]
	),
	stat("fireResist", 60, "fireResist", [0.95, 0.8], WORN, [
		"Fireproof",
		"of the Salamander",
	]),
	stat("blastResist", 64, "blastResist", [0.95, 0.8], WORN, [
		"Blastproof",
		"of the Bunker",
	]),
	stat("bulletResist", 66, "bulletResist", [0.95, 0.8], WORN, [
		"Bulletproof",
		"of the Shield",
	]),
	stat(
		"bleed",
		149,
		"bleed",
		[1, 3],
		[...CLOSE, ...SCOPED],
		["Jagged", "of Wounds"],
		WHOLE
	),

	special(
		"ignite",
		208,
		"ignite",
		[1, 1],
		[
			...BLAST,
			...BULLETS,
			...SCOPED,
			"energy",
			"fists",
			"melee",
			"sword",
			"syringe",
		],
		"of Embers",
		"on"
	),
	special(
		"critsOnKill",
		31,
		"critsOnKill",
		[1, 3],
		NOT_MEDIGUN,
		"of Fury",
		"whole"
	),
	special(
		"mark",
		218,
		"mark",
		[1, 1],
		[...BULLETS, "fists", "melee", "sniper", "sword"],
		"of Doom",
		"on"
	),
	special(
		"bulletsPierce",
		397,
		"bulletsPierce",
		[1, 2],
		BULLETS,
		"of Piercing",
		"whole"
	),
	special(
		"projectilesPierce",
		266,
		"bulletsPierce",
		[1, 1],
		["bow", "crossbow", "syringe"],
		"of Piercing",
		"on"
	),
	special(
		"uberTime",
		314,
		"uberTime",
		[1, 3],
		["medigun"],
		"of Eternity",
		"whole"
	),
	special("silent", 156, "silent", [1, 1], ["knife"], "of Silence", "on"),

	bad("badDamage", 1, "damage", [0.8, 0.95], [...DAMAGE, ...SCOPED, "sticky"]),
	bad("badFireRate", 5, "fireRate", [1.25, 1.05], FIRE_RATE),
	bad("badReload", 96, "reload", [1.4, 1.05], CLIP),
	bad("badClip", 3, "clip", [0.6, 0.75], CLIP),
	bad(
		"badAmmoPrimary",
		77,
		"ammoPrimary",
		[0.6, 0.9],
		[
			"bow",
			"crossbow",
			"flame",
			"grenade",
			"minigun",
			"rescue",
			"rocket",
			"scattergun",
			"sniper",
			"syringe",
		]
	),
	bad(
		"badAmmoSecondary",
		79,
		"ammoSecondary",
		[0.6, 0.9],
		["flare", "pistol", "revolver", "smg", "sticky"]
	),
	bad(
		"badProjectileSpeed",
		104,
		"projectileSpeed",
		[0.7, 0.9],
		["grenade", "rocket"]
	),
	bad("badBlast", 100, "blast", [0.75, 0.95], BLAST),
	bad(
		"badAccuracy",
		36,
		"accuracy",
		[1.5, 1.1],
		["minigun", "pistol", "scattergun", "shotgun", "smg"]
	),
	bad("badSwitchSpeed", 177, "switchSpeed", [1.5, 1.1], WEAPON_KINDS),
	bad("badMoveSpeed", 54, "moveSpeed", [0.9, 0.98], CLOSE),
	bad(
		"badAimSpeed",
		183,
		"aimSpeed",
		[0.7, 0.95],
		["bow", "minigun", "sniper"]
	),
	bad("badSpinUp", 86, "spinUp", [1.3, 1.05], ["minigun"]),
	bad("badBurnDamage", 72, "burnDamage", [0.6, 0.9], ["flame", "flare"]),
	bad("badBurnTime", 74, "burnTime", [0.5, 0.9], ["flame", "flare"]),
	bad("badHealRate", 7, "healRate", [0.8, 0.95], ["medigun"]),
	bad("badUberRate", 9, "uberRate", [0.8, 0.95], ["medigun"]),
	bad("badBuildings", 775, "buildings", [0.5, 0.9], SIEGE),
	bad("badFireResist", 61, "fireResist", [1.2, 1.05], WORN),
	bad("badBlastResist", 65, "blastResist", [1.2, 1.05], WORN),
	bad("badBulletResist", 67, "bulletResist", [1.2, 1.05], WORN),
];

/** The stats a weapon can be rolled with: its kind's, without what it has already. */
export function statsFor(weapon: {
	kind: WeaponKind;
	own: readonly number[];
	without: readonly string[];
}): RollStat[] {
	return ROLL_STATS.filter(
		({ group, kinds }) =>
			kinds.includes(weapon.kind) &&
			!weapon.without.includes(group) &&
			!STAT_GROUPS[group]?.some((id) => weapon.own.includes(id))
	);
}
