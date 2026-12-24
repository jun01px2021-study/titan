// Using a weapon kit up on one custom weapon, the same for every kind of kit
// (#1658, #1844): the weapon must be one that wears, whole and not wrapped, the
// kit is spent and the weapon gets its new durability, all in one transaction.
// What a kit does and refuses is in ./weapon-repair.ts and ./weapon-reinforce.ts.
//
// Every use that changes the durability counts up `weapon.repairs`. The game
// sends that number back with the wear it reports, so a report from before the
// kit changes nothing (services/game/items/weapon-wear.ts), and the game server
// that has the weapon in use reads the new number at once (the `loadout`
// section).
import {
	WEAPON_KITS,
	type WeaponKitKind,
	weaponKitKind,
} from "@hype/contracts/weapon-kits";
import { type WeaponWear, weaponWear } from "@hype/contracts/weapon-wear";
import type { mongoose } from "@hype/db";

import { latestHold } from "../market/item-hold";
import { assertNotBroken } from "./broken";
import { InventoryError } from "./errors";
import { repairCopy } from "./item-gateway-wear";
import { consume, loadOwned } from "./items";
import type { UseToolInput } from "./tool-items";
import { weaponRarity } from "./weapon-rarity";
import { assertNotWrapped } from "./wrapped";

/** What a kit did to a weapon. */
export interface WeaponKitUse {
	after: WeaponWear;
	before: WeaponWear;
	/** The weapon's `_id`. */
	itemId: string;
}

/** The weapon a kit is used on, as the kit sees it. */
export interface KitTarget {
	rarity: string;
	wear: WeaponWear;
}

/** "This weapon can not be repaired": the word for each kind of kit. */
const DONE_WORDS: Readonly<Record<WeaponKitKind, string>> = {
	reinforce: "reinforced",
	repair: "repaired",
};

type OwnedRow = Awaited<ReturnType<typeof loadOwned>>["row"];

/** The weapon of the copy and its wear, when a kit of this kind works on it. */
function kitWeapon(row: OwnedRow, kind: WeaponKitKind) {
	const { weapon } = row;
	const wear = weapon ? weaponWear(weapon) : null;
	if (!(weapon && wear)) {
		throw new InventoryError(
			409,
			"NOT_REPAIRABLE",
			`A ${WEAPON_KITS[kind].type} works on custom weapons that wear down, and on nothing else.`
		);
	}
	assertNotBroken(row, DONE_WORDS[kind]);
	assertNotWrapped(row, DONE_WORDS[kind]);
	return { weapon, wear };
}

/**
 * Spend the owner's kit `toolId` on their weapon `itemId`. `result` says how much
 * durability the weapon has then, or throws when the kit is not for it; the same
 * number as before spends the kit and leaves the weapon as it is.
 */
export async function spendWeaponKit(
	session: mongoose.ClientSession,
	kind: WeaponKitKind,
	{ itemId, steamId, toolId, userId }: UseToolInput,
	result: (target: KitTarget) => number
): Promise<WeaponKitUse> {
	const owner = { steamId: steamId ?? "", userId };
	const { row } = await loadOwned(owner, itemId, session);
	const { weapon, wear } = kitWeapon(row, kind);
	const left = result({ rarity: weaponRarity(weapon), wear });
	const kit = await loadOwned(owner, toolId, session);
	if (weaponKitKind(kit.item.type) !== kind) {
		throw new InventoryError(
			400,
			"NOT_A_WEAPON_KIT",
			`This item is not a ${WEAPON_KITS[kind].type}.`
		);
	}
	assertNotWrapped(kit.row, "used");
	const spent = await consume(owner, kit.row._id, session, {
		event: "used",
		ref: { id: row._id, type: "InventoryItem" },
		via: "applied",
	});
	if (left !== wear.left) {
		const done = await repairCopy(
			{ _id: row._id, repairs: weapon.repairs ?? 0 },
			userId,
			left,
			session,
			latestHold([spent])
		);
		if (!done) {
			throw new InventoryError(
				409,
				"ITEM_GONE",
				"This weapon changed meanwhile. Nothing was spent or changed; try again."
			);
		}
	}
	const after = weaponWear({ ...weapon, durability: left }) ?? wear;
	return { after, before: wear, itemId: String(row._id) };
}
