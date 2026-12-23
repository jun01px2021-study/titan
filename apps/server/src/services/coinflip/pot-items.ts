// The items of a coinflip side or a jackpot deposit as everybody sees them:
// the snapshot taken when they were staked, with what the copy the game holds
// (or held) shows of itself (#1621).
import type { ItemView } from "@hype/contracts/coinflip";
import type { mongoose } from "@hype/db";

import { ownLook } from "../casino/common";
import { storeCatalog } from "../inventory/catalog-cache";
import { heldCopies, withCopy } from "../inventory/item-copies";

type Id = mongoose.Types.ObjectId;

/** What a coinflip row and a jackpot row both keep of a staked item. */
export interface PotItemRow {
	_id: Id;
	/** The held copy. */
	bankItemId: Id;
	description: string;
	image: string;
	name: string;
	price: number;
	quality: string;
	storeItemId?: Id;
}

/** The view of each pot row, by row id. */
export async function potItemViews(
	rows: readonly PotItemRow[]
): Promise<Map<string, ItemView>> {
	if (rows.length === 0) {
		return new Map();
	}
	const [catalog, copies] = await Promise.all([
		storeCatalog(
			new Set(rows.flatMap((i) => (i.storeItemId ? String(i.storeItemId) : [])))
		),
		heldCopies(
			rows.map((i) => i.bankItemId),
			null
		),
	]);
	return new Map(
		rows.map((i) => {
			const itemId = i.storeItemId ? String(i.storeItemId) : undefined;
			const def = itemId ? catalog.get(itemId) : undefined;
			const view: ItemView = {
				...ownLook(def),
				description: i.description,
				id: String(i._id),
				image: i.image,
				itemId,
				name: i.name,
				price: i.price,
				quality: i.quality,
				type: def?.type,
			};
			return [view.id, withCopy(view, copies.get(String(i.bankItemId)))];
		})
	);
}
