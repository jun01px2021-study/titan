// The item type and the loadout slots of the mini hats (#1998), apart from
// ./mini-hats: nearly every page asks if an item is one, and only a page that
// draws a hat needs the list with their game files and sizes.
//
// Pure data and functions: web, native and the server import this file.

/** The stored item type; the names of its items start with it. */
export const MINI_HAT_ITEM_TYPE = "Mini Hat";

/** Hats that fit on one pet, and on one building. */
export const MINI_HAT_LIMIT = 3;

/** The loadout slots of the hats on the pet, the lowest hat first. */
export const PET_HAT_SLOT_IDS = [101, 102, 103] as const;

/** The loadout slots of the hats on the buildings, the lowest hat first. */
export const BUILDING_HAT_SLOT_IDS = [104, 105, 106] as const;

/** All six: one copy is in one of them at most (per preset). */
export const MINI_HAT_SLOT_IDS: readonly number[] = [
	...PET_HAT_SLOT_IDS,
	...BUILDING_HAT_SLOT_IDS,
];

/** Names of the slots, a number follows. */
export const PET_HAT_SLOT_LABEL = "Pet Hat";
export const BUILDING_HAT_SLOT_LABEL = "Building Hat";

/** Is this the item type of a mini hat? Also "Limited ..." and "Signature ...". */
export const isMiniHatType = (type: string | null | undefined): boolean =>
	(type ?? "").includes(MINI_HAT_ITEM_TYPE);

export const isMiniHatSlot = (slot: number): boolean =>
	MINI_HAT_SLOT_IDS.includes(slot);
