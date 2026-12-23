// A Gift Wrap present (#1351) in the inventory list and the inspect view: a
// player who did not wrap it gets the present, and the item inside does not
// leave the server. Trades do the same (services/market/present-items.ts).
import {
	type ItemWrapView,
	PRESENT_IMAGE,
	PRESENT_NAME,
	presentFrom,
} from "@hype/contracts/gift-wrap";

import { InventoryItemModel, mongoose } from "@hype/db";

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
 * Presents (#1351) to leave out of a list. The shop takes none. A search, a
 * filter or a grouped row would tell what is inside, so there only the
 * presents the viewer wrapped are listed, as the item they hold.
 *
 * They are looked up first, in a small index of presents, and left out by
 * `_id`: the list's own indexes hold `_id` and not `wrap`, so a filter on
 * `wrap` would read every copy of the backpack.
 */
export async function presentFilter(
	userId: mongoose.Types.ObjectId,
	input: PageFilters,
	viewer: HistoryViewer | null
): Promise<Record<string, unknown>> {
	const shop = input.mode === "sell" || input.mode === "delete";
	const narrowed =
		input.mode === "group" ||
		input.book ||
		input.item ||
		input.search ||
		input.quality ||
		input.tradable ||
		(input.category && input.category !== "Any");
	if (!(shop || narrowed)) {
		return {};
	}
	const own =
		viewer && !shop ? { $ne: new mongoose.Types.ObjectId(viewer.id) } : {};
	const hidden = await InventoryItemModel.find(
		{ userId, "wrap.by": { $type: "objectId" as const, ...own } },
		{ _id: 1 }
	).lean();
	return hidden.length > 0
		? { _id: { $nin: hidden.map((row) => row._id) } }
		: {};
}
