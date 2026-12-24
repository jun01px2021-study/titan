// One item view for every place that shows a copy (#1621): an item definition
// plus what this one copy has (./copy-marks.ts). A place that knows which copy
// it shows reads it here, by inventory id, by held row, by serial or from the
// rows it already has, and adds it to its own item with `withCopy`; it never
// sends the catalogue item alone.
import {
	PRESENT_IMAGE,
	PRESENT_NAME,
	presentFrom,
} from "@hype/contracts/gift-wrap";
import type { ItemCopyView } from "@hype/contracts/item-copy";
import {
	BankItemModel,
	InventoryItemModel,
	MarketListingModel,
	type mongoose,
} from "@hype/db";

import { storeCatalog } from "./catalog-cache";
import {
	copyMarks,
	MARK_FIELDS,
	type MarkRead,
	shownMarks,
	withRolledName,
} from "./copy-marks";
import type { HistoryViewer } from "./history-players";
import { hidesItem } from "./present-view";

type Id = string | mongoose.Types.ObjectId;
type Session = mongoose.ClientSession | null;

/** A stored copy, wherever it is kept: inventory, held row or listing. */
export interface StoredCopy extends MarkRead {
	itemId: Id;
	/** Its owner: their level is on a title that shows it. */
	userId: Id;
}

/** The projection `copyViews` needs. */
export const COPY_FIELDS = { ...MARK_FIELDS, itemId: 1, userId: 1 } as const;

const viewerOf = (id: Id | null): HistoryViewer | null =>
	id === null ? null : { id: String(id) };

/** The view of each stored copy, in order; staff see a private giver's name. */
async function viewsFor(
	rows: readonly StoredCopy[],
	viewer: HistoryViewer | null
): Promise<ItemCopyView[]> {
	if (rows.length === 0) {
		return [];
	}
	const catalog = await storeCatalog(
		new Set(rows.map((row) => String(row.itemId)))
	);
	const marks = await copyMarks(rows, viewer, {
		items: rows.map((row) => catalog.get(String(row.itemId)) ?? {}),
		ownerId: rows.map((row) => row.userId),
	});
	return marks.map(shownMarks);
}

/**
 * The view of each stored copy, in order, as `viewerId` sees it (null:
 * anybody). It has only the marks the copy has.
 */
export const copyViews = (
	rows: readonly StoredCopy[],
	viewerId: Id | null
): Promise<ItemCopyView[]> => viewsFor(rows, viewerOf(viewerId));

/** The views of `rows` by what `keyOf` says of each. */
async function viewsBy<T extends StoredCopy, K>(
	rows: readonly T[],
	viewer: HistoryViewer | null,
	keyOf: (row: T) => K
): Promise<Map<K, ItemCopyView>> {
	const views = await viewsFor(rows, viewer);
	return new Map(rows.map((row, i) => [keyOf(row), views[i] ?? {}]));
}

type Row = StoredCopy & { _id: Id };

/** The copies in inventories, by inventory id; one that is gone is absent. */
export async function inventoryCopies(
	ids: readonly unknown[],
	viewerId: Id | null,
	session: Session = null
): Promise<Map<string, ItemCopyView>> {
	if (ids.length === 0) {
		return new Map();
	}
	const rows = await InventoryItemModel.find({ _id: { $in: ids } }, COPY_FIELDS)
		.session(session)
		.lean<Row[]>();
	return await viewsBy(rows, viewerOf(viewerId), (row) => String(row._id));
}

/** The copies a game, a giveaway or a box holds or held, by held row id. */
export async function heldCopies(
	bankIds: readonly unknown[],
	viewerId: Id | null,
	session: Session = null
): Promise<Map<string, ItemCopyView>> {
	if (bankIds.length === 0) {
		return new Map();
	}
	const rows = await BankItemModel.find({ _id: { $in: bankIds } }, COPY_FIELDS)
		.session(session)
		.lean<Row[]>();
	return await viewsBy(rows, viewerOf(viewerId), (row) => String(row._id));
}

interface ListedCopy {
	itemId: Id;
	sellerId: Id;
	snapshot?: MarkRead | null;
}

/** The copy a market listing sells: the listing keeps all of it. */
export const listedCopy = (listing: ListedCopy): StoredCopy => ({
	...listing.snapshot,
	itemId: listing.itemId,
	userId: listing.sellerId,
});

/**
 * The copies with these serials, where they are now: in an inventory, held by
 * a game or listed on the market. Says nothing about privacy: a place that
 * names copies of a private inventory leaves those out itself
 * (`copyStates`, ../core/item-links.ts).
 */
export async function serialCopies(
	serials: readonly number[],
	viewer: HistoryViewer | null
): Promise<Map<number, ItemCopyView>> {
	const wanted = [...new Set(serials)].filter((one) => one > 0);
	if (wanted.length === 0) {
		return new Map();
	}
	const serial = { $in: wanted };
	const [owned, held, listed] = await Promise.all([
		InventoryItemModel.find({ serial }, COPY_FIELDS).lean<StoredCopy[]>(),
		BankItemModel.find({ deleted: false, serial }, COPY_FIELDS).lean<
			StoredCopy[]
		>(),
		MarketListingModel.find(
			{ "snapshot.serial": serial, status: "active" },
			{ itemId: 1, sellerId: 1, snapshot: 1 }
		).lean<ListedCopy[]>(),
	]);
	return await viewsBy(
		[...listed.map(listedCopy), ...held, ...owned],
		viewer,
		(row) => row.serial ?? 0
	);
}

/** The fields that would tell what is inside a present, as the present has them. */
const presentFields = (wrap: Parameters<typeof presentFrom>[0]) => ({
	colouredName: undefined,
	description: `${presentFrom(wrap)}. Unwrap it to see what is inside.`,
	effect: null,
	function: "",
	image: PRESENT_IMAGE,
	itemId: "",
	legacyId: null,
	name: PRESENT_NAME,
	quality: "Uncommon",
	type: "Present",
	typeExplanation: null,
});

/**
 * `item` as this copy shows it. A present somebody else wrapped (#1351) shows
 * as the present: only the fields `item` has are replaced, so its shape stays.
 */
export function withCopy<T extends object>(
	item: T,
	copy: ItemCopyView | null | undefined
): T & ItemCopyView {
	if (!copy) {
		return item as T & ItemCopyView;
	}
	if (!(copy.wrap && hidesItem(copy.wrap))) {
		return { ...withRolledName(item, copy), ...copy };
	}
	const hidden = Object.entries(presentFields(copy.wrap)).filter(
		([field]) => field in item
	);
	return {
		...item,
		...Object.fromEntries(hidden),
		wrap: copy.wrap,
	} as T & ItemCopyView;
}
