// TF2's classes, apart from ./weapon-loadout: every page with an item preview
// asks for a weapon's class, and only the loadout needs the zod schemas.
//
// Pure data and functions: web, native and the server import this file.

/** TF2's classes as TFClassType numbers, in the loadout screen's order. */
export const WEAPON_CLASSES = [
	{ classType: 1, id: "scout", name: "Scout" },
	{ classType: 3, id: "soldier", name: "Soldier" },
	{ classType: 7, id: "pyro", name: "Pyro" },
	{ classType: 4, id: "demoman", name: "Demoman" },
	{ classType: 6, id: "heavy", name: "Heavy" },
	{ classType: 9, id: "engineer", name: "Engineer" },
	{ classType: 5, id: "medic", name: "Medic" },
	{ classType: 2, id: "sniper", name: "Sniper" },
	{ classType: 8, id: "spy", name: "Spy" },
] as const;
export type WeaponClass = (typeof WEAPON_CLASSES)[number];
export type WeaponClassId = WeaponClass["id"];

export const weaponClassOf = (classType: number): WeaponClass | undefined =>
	WEAPON_CLASSES.find((c) => c.classType === classType);
