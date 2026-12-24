// Site items (#933, #1335, #438): the Flair and Wardrobe looks, as ordinary
// items (@hype/contracts/site-items says which store item is
// which look). The ensure job writes them to the item list at their
// catalogue's price; existing rows, and staff edits, stay. From there on the
// shop, the inventory, the Marketplace and gifts treat them like any item.
// What makes one special is only this: a player may wear the look while they
// hold a copy (../flair/ownership.ts, ../wardrobe/wardrobe.ts).
//
// An earned look (season, battle pass, achievement, birthday, event) is one
// too, without a price: no shop, chest or drop has it, and it stays with its
// player. One that is still a surprise is not added yet (`secretLooks`).
import { plainText } from "@hype/contracts/colour-codes";
import { flairListed } from "@hype/contracts/flair-birthday";
import {
	FLAIR,
	FLAIR_KIND_LABEL,
	type FlairKind,
	findFlairItem,
	flairPriceCents,
	flairTradeable,
} from "@hype/contracts/flair-catalog";
import { flairBlurb } from "@hype/contracts/flair-words";
import {
	SITE_FLAIR_IDS,
	SITE_ITEM_TYPE,
	SITE_THEME_TYPE,
	SITE_WARDROBE_IDS,
	type SiteItemKind,
	type SiteItemSource,
	siteFlairImage,
	siteItemFunction,
	siteItemIds,
	siteItemLegacyId,
	siteItemOfLegacyId,
	WEBSITE_THEME_TYPE,
} from "@hype/contracts/site-items";
import {
	findWardrobeItem,
	KIND_LABEL,
	priceCents,
	type WardrobeKind,
} from "@hype/contracts/wardrobe-catalog";
import {
	FlairUnlockModel,
	InventoryItemModel,
	type mongoose,
	StoreItemModel,
} from "@hype/db";

import { type CatalogItemDef, ensureReleasedItems } from "./released-items";
import { NOT_WRAPPED } from "./wrapped";

type ObjectId = mongoose.Types.ObjectId;
type Session = mongoose.ClientSession;

/** The Wardrobe has one price per kind; the rarity follows it. */
const WARDROBE_QUALITY: Record<WardrobeKind, CatalogItemDef["quality"]> = {
	avatar: "Rare",
	stance: "Common",
	taunt: "Uncommon",
	unusual: "Epic",
};

/** Whole looks have a stored type of their own (#1616, #1784). */
const TYPE_OF_KIND: Partial<Record<FlairKind, string>> = {
	siteTheme: WEBSITE_THEME_TYPE,
	theme: SITE_THEME_TYPE,
};

function flairDef(id: string): CatalogItemDef[] {
	const item = findFlairItem(id);
	const earned = item !== undefined && !flairTradeable(item);
	const price = item && !earned ? flairPriceCents(item) : 0;
	const legacyId = siteItemLegacyId({ id, source: "flair" });
	if (!item || price === null || legacyId === null) {
		return [];
	}
	return [
		{
			description: `${FLAIR_KIND_LABEL[item.kind]}. ${flairBlurb(item)}`,
			function: siteItemFunction({ id, source: "flair" }),
			image: siteFlairImage(id),
			legacyId,
			...(earned ? { locked: true } : {}),
			name: plainText(item.name),
			price,
			quality: item.quality as CatalogItemDef["quality"],
			type: TYPE_OF_KIND[item.kind] ?? SITE_ITEM_TYPE,
		},
	];
}

function wardrobeDef(id: string): CatalogItemDef[] {
	const item = findWardrobeItem(id);
	const legacyId = siteItemLegacyId({ id, source: "wardrobe" });
	if (!item || legacyId === null) {
		return [];
	}
	return [
		{
			description: `${KIND_LABEL[item.kind]}. ${item.blurb}`,
			function: siteItemFunction({ id, source: "wardrobe" }),
			image: item.image,
			legacyId,
			name: item.name,
			price: priceCents(item),
			quality: WARDROBE_QUALITY[item.kind],
			type: SITE_ITEM_TYPE,
		},
	];
}

/** The items to sell, and the ones players earn. */
export const siteItemDefs = (): CatalogItemDef[] => [
	...SITE_FLAIR_IDS.flatMap(flairDef),
	...SITE_WARDROBE_IDS.flatMap(wardrobeDef),
];

const EVENT_LOOKS: readonly string[] = FLAIR.filter(
	(item) => item.event !== undefined
).map((item) => item.id);

/**
 * Looks nobody may see yet, by the rule of every flair list
 * (@hype/contracts/flair-listing): a birthday hat of a later year, and an
 * event look before the first player has it. A row given in the meantime
 * counts as owned, and becomes a copy once the item is there.
 */
async function secretLooks(now: Date): Promise<ReadonlySet<string>> {
	const given = new Set<string>(
		await FlairUnlockModel.distinct("itemId", {
			itemId: { $in: [...EVENT_LOOKS] },
		})
	);
	return new Set(
		FLAIR.filter(
			(item) =>
				!flairListed(item, now.getTime()) ||
				(item.event !== undefined && !given.has(item.id))
		).map((item) => item.id)
	);
}

/** Adds the site items the catalogue is missing. */
export async function ensureSiteItems(now = new Date()): Promise<number> {
	const secret = await secretLooks(now);
	return await ensureReleasedItems(
		siteItemDefs().filter(
			({ legacyId }) => !secret.has(siteItemOfLegacyId(legacyId)?.id ?? "")
		)
	);
}

/** Functions of the site items of one kind (the shop's kind chips). */
export const siteItemFunctionsOfKind = (kind: SiteItemKind): string[] => [
	...SITE_FLAIR_IDS.filter((id) => findFlairItem(id)?.kind === kind).map((id) =>
		siteItemFunction({ id, source: "flair" })
	),
	...SITE_WARDROBE_IDS.filter((id) => findWardrobeItem(id)?.kind === kind).map(
		(id) => siteItemFunction({ id, source: "wardrobe" })
	),
];

/** Store item id of each site item the catalogue has, by its own id. */
export async function siteStoreItems(
	source: SiteItemSource,
	ids: readonly string[] = siteItemIds(source),
	session?: Session
): Promise<Map<string, ObjectId>> {
	const legacyIds = ids
		.map((id) => siteItemLegacyId({ id, source }))
		.filter((id) => id !== null);
	if (legacyIds.length === 0) {
		return new Map();
	}
	const docs = await StoreItemModel.find(
		{ legacyId: { $in: legacyIds } },
		{ legacyId: 1 },
		{ session }
	).lean<{ _id: ObjectId; legacyId: number }[]>();
	return new Map(
		docs.map((doc) => [siteItemOfLegacyId(doc.legacyId)?.id ?? "", doc._id])
	);
}

/**
 * Ids of the site items the player holds a copy of. A present still wrapped
 * is not held yet, and neither is a copy on the Marketplace or in a game.
 */
export async function heldSiteItems(
	userId: string | ObjectId,
	source: SiteItemSource,
	{ ids, session }: { ids?: readonly string[]; session?: Session } = {}
): Promise<Set<string>> {
	const items = await siteStoreItems(source, ids, session);
	if (items.size === 0) {
		return new Set();
	}
	const held = new Set(
		(
			await InventoryItemModel.distinct(
				"itemId",
				{
					itemId: { $in: [...items.values()] },
					quantity: { $gt: 0 },
					userId,
					...NOT_WRAPPED,
				},
				{ session }
			)
		).map(String)
	);
	return new Set(
		[...items].filter(([, _id]) => held.has(String(_id))).map(([id]) => id)
	);
}
