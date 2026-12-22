// What "Share to feed" (#1429) writes, who may share one copy, and what the
// link of a shared item opens on the shop, gift shop and Supply Store pages.
import { plainText } from "@hype/contracts/colour-codes";
import type { ItemHistory } from "@hype/contracts/item-history";
import {
	type ItemTarget,
	isItemRef,
	itemToken,
} from "@hype/contracts/item-mentions";
import type { SupplyOffer } from "@hype/contracts/supply";

import type { Kind } from "@/components/commerce/gift-purchase";
import type { GiftShop, ShopItem } from "@/components/commerce/types";

/** The draft a share starts with: the item, and room to write after it. */
export const sharedText = (name: string, target: ItemTarget): string =>
	`${itemToken(plainText(name), target)} `;

/** The item a page's `?item=` names, or null. */
export function itemParam(
	params: Record<string, string | string[] | undefined>
): string | null {
	const raw = Array.isArray(params.item) ? params.item[0] : params.item;
	return raw && isItemRef(raw) ? raw.toLowerCase() : null;
}

/** The gift a link names, as the gift shop opens it; null when not sold. */
export function giftOf(
	shop: GiftShop | undefined,
	ref: string | null
): { item: ShopItem; kind: Kind } | null {
	if (!(shop && ref)) {
		return null;
	}
	const shelves: [Kind, ShopItem[]][] = [
		["plus", shop.plus],
		["giftcard", shop.giftcards],
		["exppack", shop.exppacks],
	];
	for (const [kind, items] of shelves) {
		const item = items.find((i) => i.id === ref || String(i.legacyId) === ref);
		if (item) {
			return { item, kind };
		}
	}
	return null;
}

/** The first offer that holds the item a link names, or null. */
export const offerOf = (
	offers: readonly SupplyOffer[] | undefined,
	ref: string | null
): SupplyOffer | null =>
	offers?.find((offer) => offer.items.some((item) => item.id === ref)) ?? null;

/**
 * Whether the copy's page offers the share: not a wrapped present, and an
 * item of a private player only to that player (on the market everyone sees
 * it). The server checks the same when the post is sent.
 */
export function mayShareCopy(
	{ events, state }: Pick<ItemHistory, "events" | "state">,
	steamId: string | null | undefined
): boolean {
	// Newest first: the last thing a Gift Wrap did to this copy.
	const wrap = events.find(
		({ event }) => event === "wrapped" || event === "unwrapped"
	);
	if (wrap?.event === "wrapped") {
		return false;
	}
	if (state.kind === "listed" || !state.holder?.private) {
		return true;
	}
	return Boolean(steamId) && state.holder.steamId === steamId;
}
