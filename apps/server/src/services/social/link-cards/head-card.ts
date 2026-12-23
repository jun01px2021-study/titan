// A link to a Bounty Head's page (#52): the page's own share picture is the
// generic trophy, because a head is drawn in the reader's browser. So the card
// brings the item with its head, and the site draws the item card.
import {
	itemTargetHref,
	itemTargetOf,
	itemToken,
} from "@hype/contracts/item-mentions";
import type { LinkCardView } from "@hype/contracts/link-card-schemas";
import { cardDomain, LINK_CARD_TITLE_MAX } from "@hype/contracts/link-cards";
import { ownSitePath } from "@hype/contracts/own-site";

import { lookupItems } from "../../core/item-links";

/**
 * The card of a link to a head, or null for every other link. A head in a
 * private inventory has none: its page says no more than any other page.
 */
export async function headCardFor(url: string): Promise<LinkCardView | null> {
	const target = itemTargetOf(ownSitePath(url) ?? "");
	if (target?.place !== "copy") {
		return null;
	}
	const href = itemTargetHref(target);
	const item = (await lookupItems([itemToken("Item", target)])).get(href);
	const head = item?.copy?.head;
	if (!(item && head) || item.ownerId) {
		return null;
	}
	const { copy, fn, id, image, name, quality, type } = item;
	return {
		description: "",
		domain: cardDomain(url),
		image: null,
		item: { ...copy, fn, head, href, id, image, name, quality, type },
		layout: "text",
		siteName: null,
		title: `The head of ${head.victim.name}`.slice(0, LINK_CARD_TITLE_MAX),
		url,
	};
}
