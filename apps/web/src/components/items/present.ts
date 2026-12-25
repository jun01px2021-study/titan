// A Gift Wrap present (#1351) as every place shows it: until it is unwrapped it
// is the present, not the item inside (its name, picture, quality, level, gift
// mark, Shiny mark, Unusual effect, paint, title size, styles, wear and the serial of its
// history page). The player who wrapped it sees the present too, with the item
// next to it (`insideOf`, #1778).
import {
	PRESENT_IMAGE,
	PRESENT_NAME,
	PRESENT_TYPE,
	presentFrom,
} from "@hype/contracts/gift-wrap";
import type { ItemCopyView } from "@hype/contracts/item-copy";
import type { ItemPaint } from "@hype/contracts/item-paint";

interface PresentLike extends Omit<ItemCopyView, "paint"> {
	color?: string | null;
	colouredName?: string;
	description?: string | null;
	function?: string | null;
	image?: string | null;
	itemId?: string | null;
	limited?: boolean | null;
	name: string;
	paint?: ItemPaint | null;
	quality?: string | null;
	type?: string | null;
	typeExplanation?: string | null;
}

const describePresent = (wrap: NonNullable<PresentLike["wrap"]>): string =>
	wrap.self
		? "You wrapped this. Only you can see what is inside."
		: `${presentFrom(wrap)}. Unwrap it to see what is inside.`;

/** The item inside a present you wrapped yourself; null for any other copy. */
export const insideOf = <T extends PresentLike>(item: T): T | null =>
	item.wrap?.self && item.type !== PRESENT_TYPE
		? { ...item, wrap: null }
		: null;

/**
 * What you know of the copy: your own present is the item inside, anyone
 * else's the present. For a search, a filter or a sort, not for a picture.
 */
export const asKnown = <T extends PresentLike>(item: T): T =>
	item.wrap?.self ? item : asPresent(item);

/** The copy as shown: the present in place of a wrapped item, else itself. */
export function asPresent<T extends PresentLike>(item: T): T {
	if (!item.wrap) {
		return item;
	}
	// Same fields, other values: the cast only widens the literal back to T.
	return {
		...item,
		color: null,
		colouredName: undefined,
		customName: null,
		customText: null,
		description: describePresent(item.wrap),
		function: "",
		gift: null,
		head: null,
		image: PRESENT_IMAGE,
		itemId: "",
		level: null,
		limited: false,
		name: PRESENT_NAME,
		opensAt: null,
		paint: null,
		pet: null,
		quality: "Uncommon",
		serial: null,
		shiny: undefined,
		strange: null,
		styles: null,
		titleKey: undefined,
		titleSize: null,
		type: PRESENT_TYPE,
		typeExplanation: null,
		unusual: null,
		wear: null,
	} as T;
}
