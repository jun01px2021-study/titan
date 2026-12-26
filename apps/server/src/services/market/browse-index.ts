// The Marketplace list, one entry per item with active listings: how many,
// the lowest credit price, how many ask for items and when the newest one
// was listed. Viewer-independent, so one aggregation per process per TTL
// serves every filter, sort and page of GET /api/market/browse (./browse.ts)
// and the shelves of GET /api/market/pulse (./pulse.ts).
import { BROWSE_MAX_GROUPS } from "@hype/contracts/market-browse-limits";
import {
	PET_GENDERS,
	type PetGender,
	petGender,
} from "@hype/contracts/pets/gender";
import { isShownItemType } from "@hype/contracts/shop-categories";
import { MarketListingModel } from "@hype/db";

import { cached } from "../stats/cache";
import { type ItemView, loadItemViews, type ObjectId } from "./common";
import { loadMoveRefusals } from "./item-refusals";

/**
 * Starts with "market:overview": every listing write of the market package
 * clears that prefix once it settles (listings.ts, settlement.ts), so a
 * seller sees their new listing on the next read.
 */
export const BROWSE_INDEX_CACHE_KEY = "market:overview:browse";
export const BROWSE_INDEX_TTL_MS = 15_000;

/**
 * Listings somebody can buy or trade for. Five listings of the old site have
 * no price (packages/db models/market.ts): a buy of them is refused, so
 * buyers do not see them ("$0.00"); their seller still does, to take the item
 * back. A listing that asks for items always has a price, 0 or more on top.
 */
export const HAS_PRICE = { price: { $gte: 0 } };

export interface BrowseEntry {
	/** Active listings of the item, of both kinds. */
	count: number;
	/** Of them, the listings that ask for items. */
	forItemsCount: number;
	/** Of a pet, the genders listed (#2017); left out for anything else. */
	genders?: PetGender[];
	item: ItemView;
	/** Newest active listing, ms since epoch. */
	listedAt: number;
	/** Lowest credit price in cents; null when every listing asks for items. */
	minPrice: number | null;
	/** Of them, the Shiny copies (#313); left out when there are none. */
	shinyCount?: number;
}

interface GroupRow {
	_id: ObjectId;
	count: number;
	forItems: number;
	listedAt: Date | null;
	minPrice: number | null;
	pets: { born: Date; gender?: string | null }[];
	shiny: number;
}

/** Which genders are among these listed pets. */
const gendersOf = (pets: GroupRow["pets"]): PetGender[] => {
	const found = new Set(pets.map(petGender));
	return PET_GENDERS.filter((gender) => found.has(gender));
};

async function readBrowseIndex(): Promise<BrowseEntry[]> {
	const groups = await MarketListingModel.aggregate<GroupRow>([
		{ $match: { status: "active", ...HAS_PRICE } },
		{
			$group: {
				_id: "$itemId",
				count: { $sum: 1 },
				forItems: { $sum: { $cond: [{ $eq: ["$forItems", true] }, 1, 0] } },
				// Rows of the legacy import may lack createdAt: their ObjectId time.
				listedAt: { $max: { $ifNull: ["$createdAt", { $toDate: "$_id" }] } },
				// A listing that asks for items has no credit price ($min skips null).
				minPrice: {
					$min: { $cond: [{ $eq: ["$forItems", true] }, null, "$price"] },
				},
				// Only what tells the gender of a listed pet; nothing for other items.
				pets: {
					$push: {
						$cond: [
							{ $gt: ["$snapshot.pet.born", null] },
							{
								born: "$snapshot.pet.born",
								gender: "$snapshot.pet.gender",
							},
							"$$REMOVE",
						],
					},
				},
				shiny: { $sum: { $cond: [{ $eq: ["$snapshot.shiny", true] }, 1, 0] } },
			},
		},
		// Past the cap the items with the fewest listings fall off; `_id` makes
		// the cut the same on every read.
		{ $sort: { count: -1, _id: 1 } },
		{ $limit: BROWSE_MAX_GROUPS },
	]);
	const ids = groups.map((g) => g._id);
	const [items, refusals] = await Promise.all([
		loadItemViews(ids),
		loadMoveRefusals(ids),
	]);
	return groups.flatMap((g) => {
		const item = items.get(String(g._id));
		// Switched off since: nobody can buy what is still listed.
		if (refusals.get(String(g._id))?.market) {
			return [];
		}
		// Pets stay off the list until their release (#1608).
		if (!(item && isShownItemType(item.type))) {
			return [];
		}
		return [
			{
				count: g.count,
				forItemsCount: g.forItems,
				...(g.pets.length > 0 ? { genders: gendersOf(g.pets) } : {}),
				item,
				listedAt: g.listedAt ? g.listedAt.getTime() : 0,
				minPrice: g.minPrice ?? null,
				...(g.shiny > 0 ? { shinyCount: g.shiny } : {}),
			},
		];
	});
}

/** Every item with active listings (at most BROWSE_MAX_GROUPS). */
export function browseIndex(): Promise<BrowseEntry[]> {
	return cached(BROWSE_INDEX_CACHE_KEY, BROWSE_INDEX_TTL_MS, readBrowseIndex);
}
