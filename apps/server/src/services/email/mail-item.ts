// An item of a mail: its words, picture and the facts of its copy.
import { itemImageUrl } from "@hype/contracts/items";
import { siteFlairOfImage } from "@hype/contracts/site-items";
import { tf2WardrobeOfImage } from "@hype/contracts/wardrobe-tf2";

import { copyDetail, copyName, type WordedCopy } from "../inventory/copy-words";

/** A store item; one copy of it brings what the copy has (#1621). */
export interface StoreItemLike extends WordedCopy {
	readonly image?: string | null;
	readonly quality?: string | null;
}

/** The longest line of facts a mail takes (`detail` in templates/commerce.ts). */
const DETAIL_MAX = 200;

/** What a copy has, cut to what the mail takes: a pet with a lot to say of itself. */
function mailDetail(item: StoreItemLike): string | null {
	const detail = copyDetail(item);
	return detail && detail.length > DETAIL_MAX
		? `${detail.slice(0, DETAIL_MAX - 1).trimEnd()}\u2026`
		: detail;
}

/**
 * An item as the mail shows it: clean name, icon path (none when unset, or for
 * a look only the website can draw), quality, the copy's level and effect.
 */
export function mailItem(item: StoreItemLike) {
	const drawn =
		siteFlairOfImage(item.image) !== null ||
		tf2WardrobeOfImage(item.image) !== null;
	return {
		detail: mailDetail(item),
		imageUrl: item.image && !drawn ? itemImageUrl(item.image) : null,
		name: copyName(item).slice(0, 200),
		quality: item.quality ? item.quality.slice(0, 40) : null,
	};
}
