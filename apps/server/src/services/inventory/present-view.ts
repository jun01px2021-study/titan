// A Gift Wrap present (#1351) in the inventory list and the inspect view: a
// player who did not wrap it gets the present, and the item inside does not
// leave the server. Trades do the same (services/market/present-items.ts).
import {
	type ItemWrapView,
	PRESENT_IMAGE,
	PRESENT_NAME,
	presentFrom,
} from "@hype/contracts/gift-wrap";

import { mongoose } from "@hype/db";

import type { ItemDefView } from "./catalog";
import type { HistoryViewer } from "./history-players";
import type { PageFilters } from "./page-filters";

/** True when the viewer of this copy must not know the item inside. */
export const hidesItem = (wrap: ItemWrapView | null | undefined): boolean =>
	Boolean(wrap && !wrap.self);

/** The item as the viewer sees it: the present in place of a hidden item. */
export function presentView(
	view: ItemDefView,
	wrap: ItemWrapView | null | undefined
): ItemDefView {
	if (!wrap || wrap.self) {
		return view;
	}
	return {
		description: `${presentFrom(wrap)}. Unwrap it to see what is inside.`,
		function: "",
		image: PRESENT_IMAGE,
		itemId: "",
		legacyId: null,
		levelRange: null,
		limited: false,
		name: PRESENT_NAME,
		parentId: null,
		price: 0,
		quality: "Uncommon",
		sale: 0,
		type: "Present",
		typeExplanation: null,
	};
}

/**
 * Presents (#1351) to leave out, as a filter on `wrap`. The shop takes none.
 * A search, a filter or a grouped row would tell what is inside, so there
 * only the presents the viewer wrapped are listed, as the item they hold.
 */
export function presentFilter(
	input: PageFilters,
	viewer: HistoryViewer | null
): Record<string, unknown> {
	if (input.mode === "sell" || input.mode === "delete") {
		return { wrap: null };
	}
	const narrowed =
		input.mode === "group" ||
		input.search ||
		input.quality ||
		input.tradable ||
		(input.category && input.category !== "Any");
	return narrowed
		? {
				"wrap.by": {
					$in: viewer ? [null, new mongoose.Types.ObjectId(viewer.id)] : [null],
				},
			}
		: {};
}
