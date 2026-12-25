// The items Daily Games can pay, read from the catalogue: the cheapest EXP
// Pack and every Common or Uncommon cosmetic, the pools of the other arcade
// drops. Items staff retired are left out.
import type { RewardPool } from "@hype/contracts/daily-games/rewards";
import type { RewardItem } from "@hype/contracts/daily-games/types";
import { type mongoose, StoreItemModel } from "@hype/db";

import { COSMETIC_DROP_FILTER, EXP_PACK_FILTER } from "../farm/rolls";
import { dropCandidates } from "../inventory/items";

interface ItemRow {
	_id: mongoose.Types.ObjectId;
	image?: string | null;
	name: string;
	quality?: string | null;
	type?: string | null;
}

const FIELDS = { image: 1, name: 1, quality: 1, type: 1 };

const rewardItem = (row: ItemRow): RewardItem => ({
	id: String(row._id),
	image: row.image ?? "",
	name: row.name,
	quality: row.quality ?? "",
	type: row.type ?? "",
});

/** The EXP Pack a play or a full week card gives, null when there is none. */
export async function loadExpPack(
	session?: mongoose.ClientSession
): Promise<RewardItem | null> {
	const row = await StoreItemModel.findOne(
		dropCandidates(EXP_PACK_FILTER),
		FIELDS,
		{ session }
	)
		.sort({ price: 1, _id: 1 })
		.lean<ItemRow>();
	return row ? rewardItem(row) : null;
}

/** Everything a payout can roll. Read only when something is paid out. */
export async function loadRewardPool(
	session: mongoose.ClientSession
): Promise<RewardPool> {
	const expPack = await loadExpPack(session);
	const cosmetics = await StoreItemModel.find(
		dropCandidates(COSMETIC_DROP_FILTER),
		FIELDS,
		{ session }
	)
		.sort({ _id: 1 })
		.lean<ItemRow[]>();
	return { cosmetics: cosmetics.map(rewardItem), expPack };
}
