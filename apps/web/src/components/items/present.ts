// A Gift Wrap present (#1351) as tiles and the inspect view show it: until
// it is unwrapped, a player who did not wrap it sees the present, not the
// item inside (its name, picture, quality, level, gift mark, Unusual effect,
// paint, title size, styles, wear and the serial of its history page stay hidden).
// The player who wrapped it still sees the item.
import {
	PRESENT_IMAGE,
	PRESENT_NAME,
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

/** The copy as shown: the present in place of a hidden item, else itself. */
export function asPresent<T extends PresentLike>(item: T): T {
	if (!item.wrap || item.wrap.self) {
		return item;
	}
	// Same fields, other values: the cast only widens the literal back to T.
	return {
		...item,
		color: null,
		colouredName: undefined,
		description: `${presentFrom(item.wrap)}. Unwrap it to see what is inside.`,
		function: "",
		gift: null,
		head: null,
		image: PRESENT_IMAGE,
		itemId: "",
		level: null,
		limited: false,
		name: PRESENT_NAME,
		paint: null,
		quality: "Uncommon",
		serial: null,
		styles: null,
		titleKey: undefined,
		titleSize: null,
		type: "Present",
		typeExplanation: null,
		unusual: null,
		wear: null,
	} as T;
}
