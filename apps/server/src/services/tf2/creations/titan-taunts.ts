// The Titan taunts of a TF2 loadout (#2014). A slot holds one by its number
// (@hype/contracts/taunts) and only for as long as the player has a copy of
// the item: a sold or traded one is out of the slots at the next read, on the
// site and in game, and a copied loadout keeps only those its new owner has.

import { TAUNT_ITEM_TYPE } from "@hype/contracts/taunt-type";
import { titanTauntOf } from "@hype/contracts/taunts";
import type { Loadout } from "@hype/contracts/tf2-creations/loadout";
import { InventoryItemModel, type mongoose, StoreItemModel } from "@hype/db";

type Id = string | mongoose.Types.ObjectId;
type Item = Loadout["Payload"]["items"][number];

/** The Titan taunt in a slot, by the name of its item's function. */
export const titanTauntSlug = ({
	defindex,
	slot,
}: Pick<Item, "defindex" | "slot">): string | undefined =>
	slot === "taunt" ? titanTauntOf(defindex)?.slug : undefined;

/** Those of the taunts the player has a copy of; one still wrapped as a
 * present does not count, as in game. */
async function heldTaunts(
	userId: Id,
	slugs: readonly string[]
): Promise<Set<string>> {
	const items = await StoreItemModel.find(
		{ function: { $in: slugs }, type: TAUNT_ITEM_TYPE },
		{ function: 1 }
	).lean<{ _id: mongoose.Types.ObjectId; function: string }[]>();
	const held = new Set(
		(
			await InventoryItemModel.distinct("itemId", {
				itemId: { $in: items.map((item) => item._id) },
				userId,
				"wrap.by": null,
			})
		).map(String)
	);
	return new Set(
		items.flatMap((item) => (held.has(String(item._id)) ? [item.function] : []))
	);
}

/** The loadouts without the Titan taunts the player does not have (any more).
 * Those with none cost no read. */
export async function withoutLostTaunts<Worn extends { items: Item[] }>(
	userId: Id,
	loadouts: readonly Worn[]
): Promise<Worn[]> {
	const slugs = loadouts.flatMap(({ items }) =>
		items.flatMap((item) => titanTauntSlug(item) ?? [])
	);
	if (slugs.length === 0) {
		return [...loadouts];
	}
	const held = await heldTaunts(userId, [...new Set(slugs)]);
	return loadouts.map((loadout) => ({
		...loadout,
		items: loadout.items.filter((item) => {
			const slug = titanTauntSlug(item);
			return slug === undefined || held.has(slug);
		}),
	}));
}
