// The Acrylic Swords of the old site (#1650) were items of type "Weapon" that
// the game server's give-item plugin made. This turns their definitions into
// custom weapons and gives every copy its weapon (./titan-weapons.ts). A copy
// stays the same row: same item, serial, history and owner. Run once by
// scripts/convert-titan-weapons.ts; safe to run again, which also takes in a
// copy that sat in a market listing the first time.
import {
	InventoryItemModel,
	MarketListingModel,
	StoreItemModel,
} from "@hype/db";
import { KEPT_WEAPON_ITEM_TYPE } from "@hype/game-contract";

import { armCopies } from "./item-gateway-adopt";
import { invalidateItemCaches } from "./staff-items/audit";
import { TITAN_WEAPONS } from "./titan-weapons";

export interface ConvertedWeapon {
	/** Copies given their weapon in this run. */
	armed: number;
	/** Copies in players' inventories. */
	copies: number;
	/** Why nothing was changed, or null. */
	left: string | null;
	/** Copies for sale now: run again once they are back in an inventory. */
	listed: number;
	name: string;
	owners: number;
	/** Copies in inventories that have their weapon after this run. */
	ready: number;
}

/** The type the swords had on the old site. */
const OLD_TYPE = "Weapon";

/** One row per Titan weapon. Changes them only with `write`. */
export async function convertTitanWeapons(
	write: boolean
): Promise<ConvertedWeapon[]> {
	const rows: ConvertedWeapon[] = [];
	for (const { key, legacyId, weapon } of TITAN_WEAPONS) {
		const { title } = weapon;
		// biome-ignore lint/performance/noAwaitInLoops: one definition at a time keeps a live database quiet
		const def = await StoreItemModel.findOne({ legacyId }).lean();
		const old = def?.type === OLD_TYPE;
		// Another item under that number, or a renamed one, is not touched.
		if (!(def && def.name === title && (old || def.weaponKey === key))) {
			rows.push({
				armed: 0,
				copies: 0,
				left: def ? `item ${legacyId} is ${def.name}` : "no such item",
				listed: 0,
				name: title,
				owners: 0,
				ready: 0,
			});
			continue;
		}
		const held = { itemId: def._id };
		let armed = 0;
		if (write) {
			if (old) {
				// First, so a copy handed out from here on comes with its weapon.
				// These four fields only: titan-weapons-undo.ts puts them back.
				await StoreItemModel.updateOne(
					{ _id: def._id, type: OLD_TYPE },
					{
						$set: {
							function: "",
							loadoutSlot: 0,
							type: KEPT_WEAPON_ITEM_TYPE,
							weaponKey: key,
						},
					}
				);
			}
			armed = await armCopies(def._id, weapon);
		}
		const [copies, owners, ready, listed] = await Promise.all([
			InventoryItemModel.countDocuments(held),
			InventoryItemModel.distinct("userId", held),
			InventoryItemModel.countDocuments({
				...held,
				"weapon.classType": { $exists: true },
			}),
			MarketListingModel.countDocuments({ ...held, status: "active" }),
		]);
		rows.push({
			armed,
			copies,
			left: null,
			listed,
			name: title,
			owners: owners.length,
			ready,
		});
	}
	if (write && rows.some((row) => row.left === null)) {
		invalidateItemCaches();
	}
	return rows;
}
