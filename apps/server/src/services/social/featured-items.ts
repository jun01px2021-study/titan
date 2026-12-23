// Featured items (#1430, #1613): the items of a player's Featured Items card. Only
// the choice is stored (Profile.settings.featuredItems); what the player has
// is read each time, so an item that was sold is gone from the card at once.
// Which items count and the automatic set: @hype/contracts/featured-items.
import {
	BOUNTY_HEAD_ITEM_TYPE,
	BOUNTY_HEAD_LEGACY_ID,
	TROPHY_SHELF_LIMIT,
} from "@hype/contracts/bounty-head-item";
import {
	FEATURED_ITEM_QUALITIES,
	FEATURED_ITEM_TYPES,
	FEATURED_ITEMS_MAX,
	type FeaturedItem,
	type FeaturedItemsSettings,
	featuredItemsShown,
	pickedItems,
	rarestFirst,
} from "@hype/contracts/featured-items";
import { itemEffectOf } from "@hype/contracts/item-effects";
import { MEDAL_ITEM_TYPE } from "@hype/contracts/medal-items";
import {
	InventoryItemModel,
	mongoose,
	ProfileModel,
	StoreItemModel,
} from "@hype/db";

import { HttpError } from "../../lib/errors";
import { bountyHeadViews, type StoredBountyHead } from "../bounty-heads/view";
import { itemImageUrl } from "../inventory/catalog";
import { socialNotFound } from "./errors";
import { isObjectIdString } from "./ids";

type ObjectIdT = mongoose.Types.ObjectId;

const ITEM_FIELDS = "name image quality type function";

export const toFeaturedItem = (i: {
	_id: ObjectIdT;
	function?: string;
	image?: string;
	name: string;
	quality?: string;
	type?: string;
}): FeaturedItem => ({
	...(i.function && itemEffectOf(i.type) ? { function: i.function } : {}),
	id: String(i._id),
	image: itemImageUrl(i.image),
	name: i.name,
	quality: i.quality ?? "",
	type: i.type ?? "",
});

/** On the profile's own shelves: the medals (#1478) and the trophies (#52). */
const OWN_SHELF: readonly string[] = [BOUNTY_HEAD_ITEM_TYPE, MEDAL_ITEM_TYPE];

/** Whether an item the player has is in the automatic set. */
const isAutomatic = (item: FeaturedItem): boolean =>
	!OWN_SHELF.includes(item.type) &&
	(FEATURED_ITEM_QUALITIES.includes(item.quality) ||
		FEATURED_ITEM_TYPES.includes(item.type));

/**
 * The definitions the player has a copy of, all of them or those in `among`.
 * Emptied stacks are deleted in the same transaction, but legacy rows may
 * still carry 0; a Gift Wrap present does not say what is in it (#1351).
 */
const ownedIds = (userId: ObjectIdT, among?: readonly ObjectIdT[]) =>
	InventoryItemModel.distinct("itemId", {
		...(among ? { itemId: { $in: [...among] } } : {}),
		quantity: { $gt: 0 },
		userId,
		wrap: null,
	});

/**
 * The items of the automatic set. The definitions are a small, indexed set
 * ({quality}, {type, name}), so only the owner's rows of those items are read,
 * never the whole backpack.
 */
async function automaticItems(userId: ObjectIdT): Promise<FeaturedItem[]> {
	const featured = await StoreItemModel.find({
		$or: [
			{ quality: { $in: [...FEATURED_ITEM_QUALITIES] } },
			{ type: { $in: [...FEATURED_ITEM_TYPES] } },
		],
		type: { $nin: [...OWN_SHELF] },
	})
		.select(ITEM_FIELDS)
		.lean();
	if (featured.length === 0) {
		return [];
	}
	const owned = new Set(
		(
			await ownedIds(
				userId,
				featured.map((i) => i._id)
			)
		).map(String)
	);
	return featured.filter((i) => owned.has(String(i._id))).map(toFeaturedItem);
}

/** Items the player has, by definition: all of them, or those in `among`. */
async function definitionsOf(
	userId: ObjectIdT,
	among?: readonly ObjectIdT[]
): Promise<FeaturedItem[]> {
	const ids = await ownedIds(userId, among);
	if (ids.length === 0) {
		return [];
	}
	const items = await StoreItemModel.find({
		_id: { $in: ids },
		// Every head is one definition: a head is picked as its copy.
		type: { $ne: BOUNTY_HEAD_ITEM_TYPE },
	})
		.select(ITEM_FIELDS)
		.lean();
	return items.map(toFeaturedItem);
}

interface HeadCopy {
	_id: ObjectIdT;
	bountyHead?: StoredBountyHead | null;
	serial?: number | null;
}

/** The bounty heads the player has, newest first, or those in `among`. */
async function headsOf(
	userId: ObjectIdT,
	among?: readonly ObjectIdT[]
): Promise<FeaturedItem[]> {
	const definition = await StoreItemModel.findOne({
		legacyId: BOUNTY_HEAD_LEGACY_ID,
	})
		.select(ITEM_FIELDS)
		.lean();
	if (!definition) {
		return [];
	}
	const rows = await InventoryItemModel.find(
		{
			...(among ? { _id: { $in: [...among] } } : {}),
			"bountyHead.claimEventId": { $type: "string" },
			itemId: definition._id,
			userId,
		},
		{ bountyHead: 1, serial: 1 }
	)
		.sort({ "bountyHead.claimedAt": -1 })
		.limit(TROPHY_SHELF_LIMIT)
		.lean<HeadCopy[]>();
	const views = await bountyHeadViews(rows.map((row) => row.bountyHead));
	const item = toFeaturedItem(definition);
	return rows.flatMap((row, i) => {
		const head = views[i];
		return head
			? [
					{
						...item,
						head,
						id: String(row._id),
						itemId: item.id,
						serial: row.serial ?? null,
					},
				]
			: [];
	});
}

/** The picked items the player still has, in order; only those are read. */
async function pickedOf(
	userId: ObjectIdT,
	saved: readonly string[] | null | undefined
): Promise<FeaturedItem[]> {
	const ids = (saved ?? [])
		.filter(isObjectIdString)
		.map((id) => new mongoose.Types.ObjectId(id));
	if (ids.length === 0) {
		return [];
	}
	const [items, heads] = await Promise.all([
		definitionsOf(userId, ids),
		headsOf(userId, ids),
	]);
	return pickedItems([...items, ...heads], saved);
}

/** What a profile's Featured Items card shows. */
export async function featuredItems(
	userId: ObjectIdT,
	saved: readonly string[] | null | undefined
): Promise<FeaturedItem[]> {
	const picked = await pickedOf(userId, saved);
	return picked.length > 0
		? picked
		: featuredItemsShown(await automaticItems(userId), null);
}

interface FeaturedProfile {
	settings?: { featuredItems?: string[] | null } | null;
	userId: ObjectIdT;
}

async function loadOwner(userId: string): Promise<FeaturedProfile> {
	const profile = await ProfileModel.findOne({ userId })
		.select({ "settings.featuredItems": 1, userId: 1 })
		.lean<FeaturedProfile>();
	if (!profile) {
		throw socialNotFound("This profile does not exist.");
	}
	return profile;
}

async function settingsOf(
	userId: ObjectIdT,
	saved: readonly string[] | null | undefined
): Promise<FeaturedItemsSettings> {
	const [items, heads, picked] = await Promise.all([
		definitionsOf(userId),
		headsOf(userId),
		pickedOf(userId, saved),
	]);
	const known = new Set([...items, ...heads].map(({ id }) => id));
	const owned = [
		...items,
		...heads,
		// A picked head older than the newest ones stays in the list.
		...picked.filter(({ id }) => !known.has(id)),
	];
	return {
		choices: rarestFirst(owned),
		items: picked.map(({ id }) => id),
		shown: featuredItemsShown(owned, saved, owned.filter(isAutomatic)),
	};
}

/** The owner's picker: their choice and everything they can pick. */
export async function featuredItemsSettings(
	userId: string
): Promise<FeaturedItemsSettings> {
	const profile = await loadOwner(userId);
	return settingsOf(profile.userId, profile.settings?.featuredItems);
}

/**
 * Saves the owner's choice; none is the automatic set. Throws 400
 * VALIDATION_ERROR for too many, a repeat, or an item the player does not
 * have (`details.items`), and saves nothing.
 */
export async function saveFeaturedItems(
	userId: string,
	items: readonly string[]
): Promise<FeaturedItemsSettings> {
	const profile = await loadOwner(userId);
	if (items.length > FEATURED_ITEMS_MAX) {
		throw new HttpError(
			400,
			"VALIDATION_ERROR",
			`Pick at most ${FEATURED_ITEMS_MAX} items.`
		);
	}
	if (new Set(items).size !== items.length) {
		throw new HttpError(400, "VALIDATION_ERROR", "Pick each item once.");
	}
	const picked = await pickedOf(profile.userId, items);
	const known = new Set(picked.map(({ id }) => id));
	const wrong = items.filter((id) => !known.has(id));
	if (wrong.length > 0) {
		throw new HttpError(
			400,
			"VALIDATION_ERROR",
			"You can only feature an item you have.",
			{ items: wrong }
		);
	}
	await ProfileModel.updateOne(
		{ userId: profile.userId },
		items.length > 0
			? { $set: { "settings.featuredItems": items } }
			: { $unset: { "settings.featuredItems": 1 } }
	);
	return settingsOf(profile.userId, items);
}
