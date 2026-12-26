// A Gift Wrap present (#1351) in the inventory list and the inspect view: a
// player other than the one who wrapped it and still has it gets the present,
// and the item inside does not leave the server.
import {
	type ItemWrapView,
	PRESENT_IMAGE,
	PRESENT_NAME,
	PRESENT_TYPE,
	presentFrom,
} from "@hype/contracts/gift-wrap";

import { InventoryItemModel, type mongoose } from "@hype/db";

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
		type: PRESENT_TYPE,
		typeExplanation: null,
	};
}

/** The filter that lists presents only: those a player got, and their own. */
export const isPresentFilter = (input: PageFilters): boolean =>
	input.category?.toLowerCase() === PRESENT_TYPE.toLowerCase();

/**
 * True when a filter besides the type is on. A broken weapon is never wrapped,
 * so hiding them leaves every present in its place.
 */
const isNarrowed = (input: PageFilters): boolean =>
	Boolean(
		input.book ||
			input.broken === "only" ||
			input.gender ||
			input.item ||
			input.map ||
			input.search ||
			input.quality ||
			input.shiny ||
			input.tradable ||
			input.unusual
	);

/**
 * The presents in this backpack that `viewer` may not look into: all but the
 * ones they wrapped, in their own backpack.
 */
async function presentsOf(
	userId: mongoose.Types.ObjectId,
	viewer: HistoryViewer | null,
	only: { unseen?: true } = {}
): Promise<mongoose.Types.ObjectId[]> {
	const own =
		viewer && String(viewer.id) === String(userId) ? { $ne: userId } : {};
	const rows = await InventoryItemModel.find(
		{ ...only, userId, "wrap.by": { $type: "objectId" as const, ...own } },
		{ _id: 1 }
	).lean();
	return rows.map((row) => row._id);
}

/**
 * The presents (#1351) of a list whose inside `viewer` may not know. `match`
 * leaves them out of it, since a filter, a count or a place in the order would
 * tell what is inside; `onTop` are the ones to show, each on its own, before
 * the rest, and `count` how many the filter for presents would show. The shop
 * takes no present at all.
 *
 * They are looked up first, in a small index of presents, and left out by
 * `_id`: the list's own indexes hold `_id` and not `wrap`, so a filter on
 * `wrap` would read every copy of the backpack.
 */
export async function hiddenPresents(
	userId: mongoose.Types.ObjectId,
	input: PageFilters & { presents?: boolean; unseen?: boolean },
	viewer: HistoryViewer | null
): Promise<{
	count: number;
	match: Record<string, unknown>;
	onTop: mongoose.Types.ObjectId[];
}> {
	const shop = input.mode === "sell" || input.mode === "delete";
	const hidden = await presentsOf(userId, shop ? null : viewer);
	const match = hidden.length > 0 ? { _id: { $nin: hidden } } : {};
	// A grouped list shows them where it has a place for them.
	const shown = input.mode !== "group" || input.presents;
	if (shop || !shown || isNarrowed(input) || hidden.length === 0) {
		return { count: 0, match, onTop: [] };
	}
	const presents = input.unseen
		? await presentsOf(userId, viewer, { unseen: true })
		: hidden;
	const { category } = input;
	const listed = !category || category === "Any" || isPresentFilter(input);
	return { count: presents.length, match, onTop: listed ? presents : [] };
}
