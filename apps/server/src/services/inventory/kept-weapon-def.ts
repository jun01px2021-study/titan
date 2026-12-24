// The catalog entry (StoreItem, type KEPT_WEAPON_ITEM_TYPE) of a custom weapon,
// made on the first copy:
// - a weapon kept from Mann vs. Machine (#1348) has one per name and rarity
//   (#1656), `weaponKey` `<source>:<defindex>:<title>:<rarity>`;
// - a weapon with random stats (#1838) has one per TF2 weapon, class and
//   rarity, `random:<defindex>:<classType>:<rarity>`, under the weapon's plain
//   name. The name it was rolled is on the copy (`weapon.title`), so thousands
//   of rolled names are not thousands of catalog entries.
import { StoreItemModel } from "@hype/db";
import {
	KEPT_WEAPON_ITEM_TYPE,
	type KeptWeapon,
	type KeptWeaponSource,
} from "@hype/game-contract";

import type { ClientSession, ObjectId } from "../game/core/types";
import { keptWeaponPicture } from "../game/items/weapon-picture";
import { poolWeaponName } from "./random-weapons/pool";
import { isRandomWeapon } from "./random-weapons/source";
import { invalidateItemCaches } from "./staff-items/audit";
import { type RatedWeapon, weaponRarity } from "./weapon-rarity";

const RANDOM_STATS =
	" with random stats, rolled once when it was found or unboxed.";

/** The end of "Heavy primary weapon …", by where the weapon came from. */
const ORIGINS: Readonly<Record<KeptWeaponSource, string>> = {
	chest: RANDOM_STATS,
	find: RANDOM_STATS,
	giant: ", kept from a giant robot in Mann vs. Machine.",
	legend: ", kept from a Legend in Mann vs. Machine.",
	robot: ", kept from a robot in Mann vs. Machine.",
};

/** TFClassType 1..9. */
const CLASS_NAMES = [
	"",
	"Scout",
	"Sniper",
	"Soldier",
	"Demoman",
	"Medic",
	"Heavy",
	"Pyro",
	"Spy",
	"Engineer",
] as const;

const SLOT_NAMES = ["primary", "secondary", "melee"] as const;

/** The definition key of a custom weapon. */
export const keptWeaponKey = (
	weapon: Pick<KeptWeapon, "classType" | "defindex" | "title"> & RatedWeapon
): string =>
	isRandomWeapon(weapon)
		? `random:${weapon.defindex}:${weapon.classType}:${weaponRarity(weapon)}`
		: `${weapon.source}:${weapon.defindex}:${weapon.title}:${weaponRarity(weapon)}`;

/** "Heavy primary weapon, kept from a giant robot in Mann vs. Machine." */
export function keptWeaponDescription(weapon: KeptWeapon): string {
	const cls = CLASS_NAMES[weapon.classType] ?? "";
	const slot = SLOT_NAMES[weapon.slot] ?? "";
	const what = [cls, slot, "weapon"].filter(Boolean).join(" ");
	return `${what.charAt(0).toUpperCase()}${what.slice(1)}${ORIGINS[weapon.source]}`;
}

/** The name of the definition: a rolled name stays on its copy. */
const defName = (weapon: KeptWeapon): string =>
	(isRandomWeapon(weapon) && poolWeaponName(weapon.defindex)) || weapon.title;

export interface KeptWeaponDef {
	_id: ObjectId;
	image?: string;
	name: string;
	quality: string;
}

const DEF_FIELDS = { _id: 1, image: 1, name: 1, quality: 1 };

/**
 * The definition of a custom weapon, made on its first copy, in the caller's
 * transaction (an aborted one leaves no definition behind). Two first copies
 * of one weapon racing on the unique key conflict as transactions: the loser
 * re-runs and finds the winner's definition. One made while its picture could
 * not be read gets it on a later copy.
 */
export async function ensureKeptWeaponDef(
	weapon: KeptWeapon,
	session: ClientSession
): Promise<KeptWeaponDef> {
	const key = keptWeaponKey(weapon);
	const existing = await StoreItemModel.findOne(
		// `$type` as in the partial unique index, so the query can use it.
		{ weaponKey: { $eq: key, $type: "string" } },
		DEF_FIELDS,
		{ session }
	).lean<KeptWeaponDef>();
	if (existing?.image) {
		return existing;
	}
	const image = await keptWeaponPicture(weapon);
	if (existing) {
		if (image) {
			await StoreItemModel.updateOne(
				{ _id: existing._id },
				{ $set: { image } },
				{ session }
			);
			invalidateItemCaches();
		}
		return existing;
	}
	const [doc] = await StoreItemModel.create(
		[
			{
				description: keptWeaponDescription(weapon),
				image,
				isGiftable: true,
				isMarketable: true,
				isTradable: true,
				name: defName(weapon),
				price: 0,
				quality: weaponRarity(weapon),
				type: KEPT_WEAPON_ITEM_TYPE,
				weaponKey: key,
			},
		],
		{ session }
	);
	if (!doc) {
		throw new Error(`kept weapon definition ${key} was not created`);
	}
	invalidateItemCaches();
	return { _id: doc._id, name: doc.name, quality: doc.quality };
}
