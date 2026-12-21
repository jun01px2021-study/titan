// One item definition as the public item catalog (#1078) shows it: the shop's
// serialized item plus where it comes from, its season and set. The sources
// come from the same facts the staff Items page shows (staff-items/facts), so
// the catalog and staff agree on how an item is given out.
import {
	CATALOG_SOURCE_IDS,
	type CatalogSource,
	catalogSlug,
	SEASONAL_CHEST_SEASONS,
} from "@hype/contracts/item-catalog";
import type {
	CatalogItem,
	CatalogWay,
} from "@hype/contracts/item-catalog-schemas";
import { CRAFTED_QUALITIES } from "@hype/contracts/items";
import type { StaffItemRewardUse } from "@hype/contracts/staff-items";

import {
	isCheatCode,
	isExpPack,
	isGiftCard,
	isPlusGift,
	isShopItem,
	type StoreItemLean,
	serializeItem,
} from "../commerce/items";
import {
	CARD_SERIES,
	inLegacySet,
	SEASONAL_CHESTS,
} from "../inventory/catalog";
import type { StaffItemDoc } from "../inventory/staff-items/dto";
import { fixedRewards, poolRewards } from "../inventory/staff-items/facts";

/** A lean StoreItem with the fields the catalog reads. */
export interface CatalogDoc extends StoreItemLean {
	createdAt?: Date | null;
	isGiftable?: boolean | null;
	isMarketable?: boolean | null;
	isTradable?: boolean | null;
	titleKey?: string | null;
}

/** The StoreItem fields the catalog reads (a projection). */
export const CATALOG_FIELDS = {
	createdAt: 1,
	description: 1,
	featured: 1,
	function: 1,
	image: 1,
	isGiftable: 1,
	isMarketable: 1,
	isTradable: 1,
	legacyId: 1,
	maxLevel: 1,
	minLevel: 1,
	name: 1,
	parentId: 1,
	price: 1,
	quality: 1,
	retiredAt: 1,
	sale: 1,
	sold: 1,
	titleKey: 1,
	type: 1,
} as const;

const SEASONAL_LABEL = /^Seasonal chest (\S+)$/;

/** The catalog source of one staff reward fact. */
function wayOf(use: StaffItemRewardUse): CatalogWay {
	switch (use.source) {
		case "chest": {
			const fn = SEASONAL_LABEL.exec(use.label)?.[1] ?? "";
			const season = SEASONAL_CHEST_SEASONS[fn];
			return {
				detail: "random",
				label: season ? `${season} chest` : use.label,
				source: "event",
			};
		}
		case "consumable":
		case "bundle":
			return { ...use, source: "chest" };
		case "pool":
			return {
				...use,
				source: use.label.startsWith("Plain ") ? "chest" : "drop",
			};
		case "craft":
			return { ...use, source: "craft" };
		default:
			return { ...use, source: "reward" };
	}
}

/** The event season of an item (its seasonal chest pool), else null. */
export function seasonOf(legacyId: unknown): string | null {
	for (const [fn, set] of Object.entries(SEASONAL_CHESTS)) {
		if (inLegacySet(legacyId, set)) {
			return SEASONAL_CHEST_SEASONS[fn] ?? null;
		}
	}
	return null;
}

/** The trading card series an item belongs to, else undefined. */
export const cardSeriesOf = (legacyId: unknown) =>
	CARD_SERIES.find((series) => inLegacySet(legacyId, series.set));

const isGemItem = (doc: CatalogDoc) =>
	isPlusGift(doc) || isExpPack(doc) || isCheatCode(doc);

/**
 * The ways to get an item that need no database read: the shops, the code's
 * fixed pools and the random pools. `rewarded` adds the reward tables'
 * general line (the detail page lists the tables one by one instead).
 */
export function staticWays(doc: CatalogDoc): CatalogWay[] {
	const ways: CatalogWay[] = [];
	if (isShopItem(doc)) {
		ways.push({ detail: "", label: "Shop", source: "shop" });
	}
	if (isGiftCard(doc) || isGemItem(doc)) {
		ways.push({ detail: "", label: "Gift shop", source: "giftShop" });
	}
	const staff = doc as unknown as StaffItemDoc;
	for (const use of [...fixedRewards(staff), ...poolRewards(staff)]) {
		ways.push(wayOf(use));
	}
	if (
		doc.parentId &&
		!doc.retiredAt &&
		(CRAFTED_QUALITIES as readonly string[]).includes(doc.quality ?? "")
	) {
		ways.push({
			detail: "",
			label: "Chemistry Set crafts from the base item",
			source: "craft",
		});
	}
	if (doc.titleKey) {
		ways.push({
			detail: "",
			label: "Given with its title",
			source: "title",
		});
	}
	return ways;
}

/** The public catalog view of a definition. */
export function toCatalogItem(
	doc: CatalogDoc,
	rewarded: ReadonlySet<string>
): CatalogItem {
	const base = serializeItem(doc);
	const season = seasonOf(doc.legacyId);
	const sources = new Set<CatalogSource>(
		staticWays(doc).map((way) => way.source)
	);
	if (rewarded.has(base.id)) {
		sources.add("reward");
	}
	if (season || doc.type === "Event Coin") {
		sources.add("event");
	}
	if (doc.retiredAt) {
		sources.add("retired");
	}
	return {
		...base,
		currency: isGemItem(doc) ? "gems" : "credits",
		giftable: Boolean(doc.isGiftable),
		marketable: Boolean(doc.isMarketable),
		retired: Boolean(doc.retiredAt),
		season,
		set: cardSeriesOf(doc.legacyId)?.title ?? null,
		slug: catalogSlug(base),
		sources: CATALOG_SOURCE_IDS.filter((id) => sources.has(id)),
		tradable: Boolean(doc.isTradable),
	};
}
