// The trading card pictures the site's viewer steps through (#907).
import { plainText } from "@hype/contracts/colour-codes";

import type { ViewerItem } from "@/components/media-viewer/media-viewer";
import { formatNumber } from "@/lib/format";

import type { CardBaseView, CardSeries } from "./types";

type Card = CardSeries["cards"][number];

/** `?card=<itemId>`: the card whose art is open, so a link or Back/Forward opens it. */
export const CARD_PARAM = "card";

/** A card as a viewer picture: full art, with name, set, rarity and how many you have. */
export function cardItem(card: Card, set: string): ViewerItem {
	const name = plainText(card.name);
	const have =
		card.count > 0
			? `You have ${formatNumber(card.count)}`
			: "Not in your collection";
	return {
		alt: name,
		caption: name,
		id: card.itemId,
		meta: [set, card.quality, have].filter(Boolean).join(" · "),
		src: card.fullImage,
		thumb: card.image,
	};
}

/** The card a Series 5 card is based on, when it is in none of the sets. */
const baseItem = (base: CardBaseView): ViewerItem => {
	const name = plainText(base.name);
	return { alt: name, caption: name, id: base.itemId, src: base.fullImage };
};

/**
 * The viewer's pictures: the owned cards of the sets on screen (`shown`), in
 * their order, then the cards a "Based on" chip opens and `wanted` (the card
 * in the address, owned or not), looked up in every set (`all`).
 */
export function cardViewerItems(
	all: readonly CardSeries[],
	shown: readonly CardSeries[],
	wanted: string | null
): ViewerItem[] {
	const known = new Map<string, ViewerItem>();
	for (const set of all) {
		for (const card of set.cards) {
			known.set(card.itemId, cardItem(card, set.title));
		}
	}
	const items = new Map<string, ViewerItem>();
	const add = (id: string, fallback?: ViewerItem) => {
		const item = known.get(id) ?? fallback;
		// Real art only: a card without a full picture is left out.
		if (item?.src && !items.has(id)) {
			items.set(id, item);
		}
	};
	for (const set of shown) {
		for (const card of set.cards) {
			if (card.count > 0) {
				add(card.itemId);
			}
		}
	}
	for (const set of shown) {
		for (const card of set.cards) {
			if (card.base) {
				add(card.base.itemId, baseItem(card.base));
			}
		}
	}
	if (wanted) {
		add(wanted);
	}
	return [...items.values()];
}
