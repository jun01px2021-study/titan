// One item as every place hands it to its tile, its picture and its preview
// card (#1621). The API sends an item and, for a copy, the copy's own fields
// (@hype/contracts/item-copy) next to it; `shownItem` carries all of them, so
// no place drops an effect, a level or a gift on the way. A field an item does
// not carry stays unset, and the card reads it from the catalog by its id.
import type { ItemCopyView } from "@hype/contracts/item-copy";
import type { ItemPaint } from "@hype/contracts/item-paint";
import type { ItemLevelRange } from "@hype/contracts/item-schema";

import { asPresent } from "../present";
import type { ShownItem, Tf2PreviewItem } from "./preview-data";

/** An item of any API answer: a definition, a copy, a listing, a stake. */
export interface SiteItem extends Omit<ItemCopyView, "paint"> {
	/** `name` with its colour codes, when it has any (#1534). */
	colouredName?: string;
	/** Copies held, when the place showing it knows. */
	count?: number | null;
	description?: string | null;
	/** `function` of the items whose function is public, as lists send it. */
	effect?: string | null;
	function?: string | null;
	/** The definition where there is no `itemId`; else the copy or the row. */
	id?: string | null;
	image?: string | null;
	/** Item definition id. Null where no catalog item is behind the picture. */
	itemId?: string | null;
	levelRange?: ItemLevelRange | null;
	limited?: boolean | null;
	name: string;
	paint?: ItemPaint | null;
	quality?: string | null;
	/** A TF2 item from the TF2 builder. */
	tf2?: Tf2PreviewItem | null;
	type?: string | null;
	typeExplanation?: string | null;
}

/** `site` as its picture and its card show it: a hidden present as the present. */
export function shownItem(site: SiteItem): ShownItem {
	const item = asPresent(site);
	return {
		colouredName: item.colouredName,
		count: item.count ?? null,
		description: item.description ?? undefined,
		function: item.function ?? item.effect ?? undefined,
		gift: item.gift ?? null,
		head: item.head ?? null,
		image: item.image ?? null,
		// With an `itemId` field, `id` is the copy or the row, not the item.
		itemId: item.itemId === undefined ? (item.id ?? null) : item.itemId,
		level: item.level ?? null,
		levelRange: item.levelRange ?? null,
		limited: item.limited ?? null,
		name: item.name,
		paint: item.paint ?? null,
		quality: item.quality ?? null,
		serial: item.serial ?? null,
		styles: item.styles ?? null,
		tf2: item.tf2 ?? null,
		type: item.type || undefined,
		typeExplanation: item.typeExplanation ?? null,
		unusual: item.unusual ?? null,
		wear: item.wear ?? null,
	};
}

// The names from before there was one item shape. They go with the last place
// that uses them (#1621).
export const fromItemDef = shownItem;
export const fromMarketItem = shownItem;
export const fromBasic = shownItem;
