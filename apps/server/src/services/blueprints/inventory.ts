// The items a player can craft with (#1658): their custom weapons, from robots,
// giants and Legends or with random stats (#1838), each with what keeps it out.
// Equipped, favourite and traded ones are in the list with that reason, so the
// page can say why. Broken ones and presents are left out: nothing makes them
// fit. An item listed on the Marketplace has left the inventory.
import type { OwnedItem } from "@hype/contracts/blueprints";
import { weaponWear } from "@hype/contracts/weapon-wear";
import { InventoryItemModel, LoadoutSlotModel, type mongoose } from "@hype/db";
import type { KeptWeaponSource } from "@hype/game-contract";

import { tradedCopies } from "../inventory/auto-slot-rules";
import { NOT_BROKEN } from "../inventory/broken";
import { storeCatalog } from "../inventory/catalog-cache";
import { rolledName } from "../inventory/copy-marks";
import { weaponStats } from "../inventory/item-stats";
import type { Id } from "../inventory/items";
import { weaponRarity } from "../inventory/weapon-rarity";
import { NOT_WRAPPED } from "../inventory/wrapped";
import { moveBlockReason } from "../market/tradable";
import { craftItemDef } from "./recipes";

type Session = mongoose.ClientSession | null;

/** Where a craftable weapon was kept from; Titan's own swords are not one. */
const SOURCES: KeptWeaponSource[] = [
	"chest",
	"find",
	"giant",
	"legend",
	"robot",
];
/** Only the player puts these in, one by one. A Legend's weapon as well. */
const BY_HAND: ReadonlySet<string> = new Set(["Exotic", "Mythic"]);

/** A copy, and the hold of what is made from it (#483). */
export interface CraftCopy {
	heldUntil?: Date | null;
	item: OwnedItem;
}

export async function craftCopies(
	userId: Id,
	session: Session = null
): Promise<CraftCopy[]> {
	const rows = await InventoryItemModel.find(
		{
			userId,
			"weapon.source": { $in: SOURCES },
			...NOT_BROKEN,
			...NOT_WRAPPED,
		},
		{ favourite: 1, heldUntil: 1, itemId: 1, loadoutSlot: 1, weapon: 1 }
	)
		.sort({ _id: -1 })
		.session(session)
		.lean();
	if (rows.length === 0) {
		return [];
	}
	const slots = await LoadoutSlotModel.find(
		{ inventoryId: { $in: rows.map(({ _id }) => _id) }, userId },
		{ inventoryId: 1 }
	)
		.session(session)
		.lean();
	const picked = new Set(slots.map((slot) => String(slot.inventoryId)));
	const traded = await tradedCopies(userId, session);
	const catalog = await storeCatalog(rows.map((row) => String(row.itemId)));
	return rows.flatMap((row) => {
		const def = catalog.get(String(row.itemId));
		const { weapon } = row;
		if (!(def && weapon)) {
			return [];
		}
		const id = String(row._id);
		// A weapon staff made untradable can not become a kit that can be traded.
		const tradable = moveBlockReason(def, "trade") === null;
		const itemDef = craftItemDef(def);
		const item: OwnedItem = {
			...itemDef,
			acquiredAt: row._id.getTimestamp().toISOString(),
			byHand: weapon.source === "legend" || BY_HAND.has(weaponRarity(weapon)),
			equipped: Boolean(row.loadoutSlot) || picked.has(id),
			favourite: Boolean(row.favourite),
			id,
			inTrade: traded.has(id),
			listed: false,
			name: rolledName(weapon) ?? itemDef.name,
			single: true,
			stats: weaponStats(weapon),
			tradable,
			uncraftable: !tradable,
			wear: weaponWear(weapon),
		};
		return [{ heldUntil: row.heldUntil, item }];
	});
}
