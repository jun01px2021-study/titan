// The robot heads and custom weapons made before #1718 were stored as items
// that cannot be traded, listed or given; new ones are made with these flags
// on (./heads.ts, ./weapons.ts). Run once by
// scripts/backfill-kept-trade-flags.ts; safe to run again.
import { InventoryItemModel, type mongoose, StoreItemModel } from "@hype/db";
import {
	KEPT_WEAPON_ITEM_TYPE,
	ROBOT_HEAD_ITEM_TYPE,
} from "@hype/game-contract";

import { invalidateItemCaches } from "../../inventory/staff-items/audit";

const FLAGS = {
	isGiftable: true,
	isMarketable: true,
	isTradable: true,
} as const;

export interface KeptTradeFlags {
	/** Broken copies among `copies`: they still go nowhere. */
	broken: number;
	/** Copies of those definitions in players' inventories. */
	copies: number;
	/** Definitions to change, or changed with `write`. */
	definitions: number;
	type: string;
}

/** Per type, what is not tradable yet. Turns the flags on only with `write`. */
export async function openKeptItems(write: boolean): Promise<KeptTradeFlags[]> {
	const rows: KeptTradeFlags[] = [];
	for (const type of [ROBOT_HEAD_ITEM_TYPE, KEPT_WEAPON_ITEM_TYPE]) {
		const closed = {
			$or: [
				{ isGiftable: { $ne: true } },
				{ isMarketable: { $ne: true } },
				{ isTradable: { $ne: true } },
			],
			type,
		};
		// biome-ignore lint/performance/noAwaitInLoops: two types, one at a time
		const itemIds = (await StoreItemModel.distinct(
			"_id",
			closed
		)) as mongoose.Types.ObjectId[];
		const held = { itemId: { $in: itemIds } };
		const [copies, broken] = await Promise.all([
			InventoryItemModel.countDocuments(held),
			InventoryItemModel.countDocuments({
				...held,
				"weapon.brokenAt": { $ne: null },
			}),
		]);
		if (write && itemIds.length > 0) {
			await StoreItemModel.updateMany(
				{ _id: { $in: itemIds } },
				{ $set: FLAGS }
			);
			invalidateItemCaches();
		}
		rows.push({ broken, copies, definitions: itemIds.length, type });
	}
	return rows;
}
