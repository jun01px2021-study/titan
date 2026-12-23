// Titan's own weapons (#1650): items players got from Titan itself, not from a
// robot. They are custom weapons like the ones kept from MvM (type
// KEPT_WEAPON_ITEM_TYPE, the copy carries its `weapon`), so the loadout picks
// them and the game gives them. Their source is `titan`, which never wears:
// they were given to keep.
//
// The definition's `weaponKey` says which weapon it is. Every new copy of one
// gets its weapon here (./item-gateway createCopies), whoever hands it out.
//
// The Acrylic Swords were the rewards of the Tour of Destruction (2018-2019):
// an Eyelander for the Demoman that burns, with hands that grow with its level.
import type { ItemQuality } from "@hype/contracts/items";

const TITAN_WEAPON_SOURCE = "titan";

/** TF2 attribute "attach particle effect"; 1 is the fire of a burning player. */
const PARTICLE_EFFECT = 134;
const BURNING = 1;

export interface TitanWeapon {
	attrs: { id: number; value: number }[];
	classType: number;
	defindex: number;
	entityClass: string;
	rarity: ItemQuality;
	scale: number;
	slot: number;
	source: typeof TITAN_WEAPON_SOURCE;
	title: string;
}

/** Item number of the old site, rarity and hand size of each Acrylic Sword, by level. */
const ACRYLIC_SWORDS = [
	{ legacyId: 3219, rarity: "Epic", scale: 1 },
	{ legacyId: 3220, rarity: "Epic", scale: 1.5 },
	{ legacyId: 3221, rarity: "Legendary", scale: 2 },
	{ legacyId: 3222, rarity: "Legendary", scale: 2.5 },
	{ legacyId: 3223, rarity: "Mythic", scale: 3 },
] as const;

export interface TitanWeaponItem {
	key: string;
	/** `legacyId` of the definition, the same since the old site. */
	legacyId: number;
	weapon: TitanWeapon;
}

/** Every Titan weapon, with the definition it belongs to. */
export const TITAN_WEAPONS: readonly TitanWeaponItem[] = ACRYLIC_SWORDS.map(
	({ legacyId, rarity, scale }, i) => {
		const weapon: TitanWeapon = {
			attrs: [{ id: PARTICLE_EFFECT, value: BURNING }],
			classType: 4,
			defindex: 132,
			entityClass: "tf_weapon_sword",
			rarity,
			scale,
			slot: 2,
			source: TITAN_WEAPON_SOURCE,
			title: `Acrylic Sword (Lvl ${i + 1})`,
		};
		return {
			// As keptWeaponKey writes it (services/game/items/weapons).
			key: `${weapon.source}:${weapon.defindex}:${weapon.title}:${rarity}`,
			legacyId,
			weapon,
		};
	}
);

const BY_KEY = new Map(TITAN_WEAPONS.map(({ key, weapon }) => [key, weapon]));

/** The weapon a new copy of the definition with this `weaponKey` is, or undefined for any other item. */
export const titanWeaponOf = (
	weaponKey: string | null | undefined
): TitanWeapon | undefined => (weaponKey ? BY_KEY.get(weaponKey) : undefined);
