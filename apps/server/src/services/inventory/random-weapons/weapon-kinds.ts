// The kinds of weapon a random weapon can be (#1838), and the groups of them
// that can have the same stats (./stats.ts).
// Pure: no database.

/** Weapons that work alike, so they can have the same stats. */
export const WEAPON_KINDS = [
	"bow",
	"crossbow",
	"energy",
	"fists",
	"flame",
	"flare",
	"grenade",
	"knife",
	"medigun",
	"melee",
	"minigun",
	"pistol",
	"rescue",
	"revolver",
	"rocket",
	"scattergun",
	"shotgun",
	"smg",
	"sniper",
	"sticky",
	"sword",
	"syringe",
] as const;
export type WeaponKind = (typeof WEAPON_KINDS)[number];

export const BLAST = ["grenade", "rocket", "sticky"] as const;
export const BULLETS = [
	"minigun",
	"pistol",
	"revolver",
	"scattergun",
	"shotgun",
	"smg",
] as const;
export const CLOSE = ["fists", "knife", "melee", "sword"] as const;
/** Weapons with a clip that is loaded again. */
export const CLIP = [
	"grenade",
	"pistol",
	"rescue",
	"revolver",
	"rocket",
	"scattergun",
	"shotgun",
	"smg",
	"sticky",
	"syringe",
] as const;
/** Weapons whose damage may be raised against players. */
export const DAMAGE = [
	...BULLETS,
	"crossbow",
	"energy",
	"fists",
	"flame",
	"flare",
	"grenade",
	"melee",
	"rescue",
	"rocket",
	"sword",
	"syringe",
] as const;
export const FIRE_RATE = [
	...BULLETS,
	...CLOSE,
	"energy",
	"flare",
	"grenade",
	"rescue",
	"rocket",
	"sticky",
	"syringe",
] as const;
export const SLOW_HITS = [
	"bow",
	"energy",
	"fists",
	"flare",
	"grenade",
	"melee",
	"rescue",
	"revolver",
	"rocket",
	"scattergun",
	"shotgun",
	"sniper",
	"sticky",
	"sword",
] as const;
export const NOT_MEDIGUN = WEAPON_KINDS.filter((kind) => kind !== "medigun");
export const WORN = [...CLOSE, "medigun"] as const;
export const SCOPED = ["bow", "sniper"] as const;
export const SIEGE = [
	...BULLETS,
	...SCOPED,
	"energy",
	"grenade",
	"melee",
	"rocket",
	"sticky",
	"sword",
] as const;
