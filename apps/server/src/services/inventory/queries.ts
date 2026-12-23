// Read side of the inventory package (inventory grid, inspect).
// Collection book: ./collection-book.ts; loadout view: ./loadout.ts; trading
// cards: ./card-list.ts.
import { isBountyHeadType } from "@hype/contracts/bounty-head-item";
import {
	BankItemModel,
	CollectionSlotModel,
	InventoryItemModel,
	ITEM_QUALITIES,
	type mongoose,
	StoreItemModel,
} from "@hype/db";
import { headsOnCopies } from "../bounty-heads/view";
import { moveRefusals } from "../market/item-refusals";
import { staysWithOwner } from "../medals/locked";
import { withoutBroken } from "./broken";
import {
	type ItemDefView,
	isPreviewableType,
	isSellable,
	primaryAction,
	type StoreItemLike,
	sellPrice,
	slotsForType,
	toItemDefView,
} from "./catalog";
import { type CatalogItem, storeCatalog } from "./catalog-cache";
import { ownBookOf } from "./collection-sections";
import {
	type CopyMarks,
	copyMarks,
	isGiftWrap,
	shownMarks,
} from "./copy-marks";
import { type CopyRow, classCopies, copyRows, type PageRow } from "./copy-rows";
import type { HistoryViewer } from "./history-players";
import { type DetailsCopy, itemDetails } from "./item-details";
import { oid } from "./owned-counts";
import { type PageFilters, pageDefs, pageFacets } from "./page-filters";
import {
	hidesItem,
	presentFilter,
	presentsOnTop,
	presentView,
} from "./present-view";
import type { SortDir } from "./sort";
import {
	askedCopies,
	type UnusualStack,
	unusualStacks,
	withoutStacks,
} from "./unusual-stacks";

type ObjectId = mongoose.Types.ObjectId;
type Id = string | ObjectId;

export { oid, ownedCounts } from "./owned-counts";

/* ----------------------------- inventory grid ----------------------------- */

export interface InventoryRow extends ItemDefView, CopyMarks {
	/** Copies (grouped mode / loadout picker). */
	count: number;
	favourite: boolean;
	/** InventoryItem _id (first copy when grouped). */
	id: string;
	/** In the owner's collection book (#1619); sent to the owner only. */
	inBook?: boolean;
	/** This copy's level (absent when grouped or the item has no level). */
	level?: number | null;
	/** Arrived since its owner last looked (#226); sent to the owner only. */
	unseen?: boolean;
}

export interface ListInventoryInput extends PageFilters {
	/** Also count what each filter would list (the first page asks). */
	facets?: boolean;
	limit: number;
	order: number;
	page: number;
	/** Grouped: the presents from others too, each on its own, on top (#1624). */
	presents?: boolean;
	/** Only the copies their owner has not looked at yet (#226). */
	unseen?: boolean;
}

export const RARITY_HIGH_FIRST = [...ITEM_QUALITIES].reverse();

/* Ordering ------------------------------------------------------------------
 * Primary order, then item_quality ASC (legacy secondary sort), then newest
 * copy first. Name / price / rarity / quality come from the item definition,
 * so every copy of one item shares them: rows are ordered by definition first
 * (a "tie class" = definitions with equal keys) and by `_id` inside a class.
 * The catalog is joined in memory (./catalog-cache) and only the copies on the
 * requested page are read from store_inventory — the old `$lookup` + `$sort`
 * over the whole backpack made each page cost O(inventory).
 */
type SortKey = (item: CatalogItem) => number | string;

const rarityOf = (item: CatalogItem) =>
	RARITY_HIGH_FIRST.indexOf(item.quality as never);

const PRIMARY: Record<number, [SortKey, SortDir] | null> = {
	1: [(i) => i.name, 1],
	2: [(i) => i.name, -1],
	3: null,
	4: null,
	5: [(i) => i.price, -1],
	6: [(i) => i.price, 1],
	7: [rarityOf, 1],
	8: [rarityOf, -1],
};

/** Copy order inside a tie class (`_id` direction). */
const idDirection = (order: number): SortDir => (order === 4 ? 1 : -1);

const cmp = (a: number | string, b: number | string): number => {
	if (a === b) {
		return 0;
	}
	if (typeof a === typeof b) {
		return a < b ? -1 : 1;
	}
	// BSON order: numbers sort before strings.
	return typeof a === "number" ? -1 : 1;
};

/** Definition order for `order` (0 = same tie class). */
function compareDefs(order: number, a: CatalogItem, b: CatalogItem): number {
	const primary = PRIMARY[order] === undefined ? PRIMARY[1] : PRIMARY[order];
	if (!primary) {
		return 0;
	}
	const [key, dir] = primary;
	return cmp(key(a), key(b)) * dir || cmp(a.quality, b.quality);
}

const cmpId = (a: string, b: string): number => {
	if (a === b) {
		return 0;
	}
	return a < b ? -1 : 1;
};

interface OwnedDef {
	count: number;
	effect?: number; // The effect of a stack of Unusual copies (#1724).
	favourite?: boolean; // Known for those stacks only.
	firstId: string; // Oldest copy (`_id` of the grouped row).
	item: CatalogItem;
}

/**
 * Copies per item definition for one owner. `$group` on `itemId` / `_id` only,
 * so it is answered from the {userId, itemId, _id} (or {userId, favourite,
 * itemId, _id}) index without reading a document.
 */
async function ownedDefs(
	match: Record<string, unknown>
): Promise<{ defs: OwnedDef[]; orphans: boolean }> {
	const rows = await InventoryItemModel.aggregate<{
		_id: ObjectId;
		firstId: ObjectId;
		n: number;
	}>([
		{ $match: match },
		{ $group: { _id: "$itemId", firstId: { $min: "$_id" }, n: { $sum: 1 } } },
	]);
	const catalog = await storeCatalog(rows.map((r) => String(r._id)));
	const defs: OwnedDef[] = [];
	let orphans = false;
	for (const row of rows) {
		const item = catalog.get(String(row._id));
		if (item) {
			defs.push({ count: row.n, firstId: String(row.firstId), item });
		} else {
			// Rows whose definition is gone are not listed (legacy INNER JOIN).
			orphans = true;
		}
	}
	return { defs, orphans };
}

/** The stacks of Unusual copies (./unusual-stacks.ts) next to the plain ones. */
async function stackDefs(stacks: readonly UnusualStack[]): Promise<OwnedDef[]> {
	const catalog = await storeCatalog(stacks.map((stack) => stack.itemId));
	return stacks.flatMap(({ count, effect, favourite, firstId, itemId }) => {
		const item = catalog.get(itemId);
		return item ? [{ count, effect, favourite, firstId, item }] : [];
	});
}

interface PageQuery {
	match: Record<string, unknown>;
	order: number;
	skip: number;
	take: number;
}

/** The copies `ids`, newest first, as rows with what is inside (hidden later). */
async function presentRows(ids: ObjectId[], q: PageQuery): Promise<PageRow[]> {
	if (q.skip >= ids.length) {
		return [];
	}
	const copies = await classCopies(
		{ _id: { $in: ids }, userId: q.match.userId },
		null,
		-1,
		q.skip,
		q.take
	);
	return copyRows(
		copies,
		await storeCatalog(copies.map((copy) => String(copy.itemId)))
	);
}

/**
 * Grouped mode: the `presents`, then one row per definition and Unusual
 * effect, identified by its oldest copy. `q.match` finds the plain copies.
 */
async function groupedPage(
	defs: OwnedDef[],
	presents: ObjectId[],
	q: PageQuery
): Promise<{ rows: PageRow[]; total: number }> {
	const dir = idDirection(q.order);
	defs.sort(
		(a, b) =>
			compareDefs(q.order, a.item, b.item) || cmpId(a.firstId, b.firstId) * dir
	);
	const page = defs.slice(
		Math.max(0, q.skip - presents.length),
		Math.max(0, q.skip + q.take - presents.length)
	);
	const favourites = new Set<string>();
	const plain = page.filter((d) => !d.effect);
	if (plain.length > 0) {
		const ids = await InventoryItemModel.distinct("itemId", {
			...q.match,
			favourite: true,
			itemId: { $in: plain.map((d) => oid(d.item.id)) },
		});
		for (const id of ids) {
			favourites.add(String(id));
		}
	}
	const heads = await headsOnCopies(
		page.flatMap((d) => (isBountyHeadType(d.item.type) ? [d.firstId] : []))
	);
	const grouped = page.map((d) => ({
		bountyHead: heads.get(d.firstId) ?? null,
		count: d.count,
		favourite: d.favourite ?? favourites.has(d.item.id),
		id: d.firstId,
		item: d.item,
		unusual: d.effect ?? null,
	}));
	return {
		rows: [...(await presentRows(presents, q)), ...grouped],
		total: presents.length + defs.length,
	};
}

/** Definitions with equal sort keys, in order (their copies interleave by _id). */
function tieClasses(defs: OwnedDef[], order: number): OwnedDef[][] {
	defs.sort((a, b) => compareDefs(order, a.item, b.item));
	const classes: OwnedDef[][] = [];
	for (const def of defs) {
		const last = classes.at(-1);
		const head = last?.[0];
		if (last && head && compareDefs(order, head.item, def.item) === 0) {
			last.push(def);
		} else {
			classes.push([def]);
		}
	}
	return classes;
}

/**
 * One row per copy: walk the tie classes to the requested window and read
 * only the copies inside it (definitions entirely on the page in one query,
 * partially covered classes with skip/limit on their index range).
 */
async function copiesPage(
	defs: OwnedDef[],
	q: PageQuery & { filtered: boolean }
): Promise<{ rows: PageRow[]; total: number }> {
	const dir = idDirection(q.order);
	const classes = tieClasses(defs, q.order);
	const end = q.skip + q.take;
	const reads: Promise<CopyRow[]>[] = [];
	const whole: string[] = [];
	let offset = 0;
	for (const cls of classes) {
		const size = cls.reduce((n, d) => n + d.count, 0);
		const from = Math.max(q.skip, offset);
		const to = Math.min(end, offset + size);
		if (from < to) {
			const ids = cls.map((d) => d.item.id);
			if (from === offset && to === offset + size && cls.length === 1) {
				whole.push(...ids);
			} else {
				// Every owned, listed definition in one class: no id filter needed.
				const all = !q.filtered && classes.length === 1;
				reads.push(
					classCopies(q.match, all ? null : ids, dir, from - offset, to - from)
				);
			}
		}
		offset += size;
	}
	if (whole.length > 0) {
		reads.push(classCopies(q.match, whole, dir, 0, end - q.skip));
	}
	const rows = copyRows(
		(await Promise.all(reads)).flat(),
		new Map(defs.map((d) => [d.item.id, d.item]))
	);
	rows.sort(
		(a, b) => compareDefs(q.order, a.item, b.item) || cmpId(a.id, b.id) * dir
	);
	return { rows, total: offset };
}

const isOwn = (ownerId: Id, viewer: HistoryViewer | null): boolean =>
	viewer !== null && String(viewer.id) === String(ownerId);

/** Only the owner is told which of their copies are new (#226). */
const newMark = (
	row: { unseen?: boolean | null },
	ownerId: Id,
	viewer: HistoryViewer | null
) => (row.unseen && isOwn(ownerId, viewer) ? { unseen: true } : {});

/** load_inventory_items.php as a paginated JSON list (`viewer`: gift givers). */
export async function listInventory(
	userId: Id,
	asked: ListInventoryInput,
	viewer: HistoryViewer | null = null
) {
	const owner = oid(userId);
	// The book is the owner's own: nobody else filters by it or sees a mark.
	const ownBook = isOwn(owner, viewer) ? await ownBookOf(owner) : null;
	const input = { ...asked, book: ownBook ? asked.book : undefined, ownBook };
	const match: Record<string, unknown> & { userId: ReturnType<typeof oid> } = {
		...(await presentFilter(owner, input, viewer)),
		...(input.tradable ? await withoutBroken(owner) : {}),
		userId: owner,
	};
	// Quick sell / quick delete only show unfavourited items with a price.
	const sellOrDelete = input.mode === "sell" || input.mode === "delete";
	if (sellOrDelete) {
		match.favourite = false;
	}
	if (input.unseen) {
		match.unseen = true;
	}
	// An Unusual copy never counts as one of the plain ones (#1724).
	const stacks = await unusualStacks(match, viewer?.id ?? null);
	const plain = withoutStacks(match, stacks);
	const [{ defs: plainDefs, orphans }, unusual] = await Promise.all([
		ownedDefs(plain),
		stackDefs(stacks),
	]);
	const owned = [...plainDefs, ...unusual];
	const defs = pageDefs(owned, input);
	const grouped = input.mode === "group";
	const q: PageQuery = {
		match: grouped ? plain : askedCopies(match, stacks, input.unusual),
		order: input.order,
		skip: (input.page - 1) * input.limit,
		take: input.limit,
	};
	const { rows, total } = grouped
		? await groupedPage(defs, await presentsOnTop(owner, input, viewer), q)
		: await copiesPage(defs, {
				...q,
				filtered: orphans || defs.length < owned.length,
			});
	const styled = { items: rows.map((row) => row.item), ownerId: owner };
	const marks = await copyMarks(rows, viewer, grouped ? null : styled);
	const items: InventoryRow[] = rows.map((row, index) => ({
		...presentView(toItemDefView(row.item), marks[index]?.wrap),
		count: row.count,
		favourite: row.favourite,
		id: row.id,
		...(ownBook?.collected.has(row.item.id) && !hidesItem(marks[index]?.wrap)
			? { inBook: true }
			: {}),
		...shownMarks(marks[index]),
		...newMark(row, userId, viewer),
	}));
	return {
		...(input.facets ? { facets: pageFacets(owned, input) } : {}),
		items,
		limit: input.limit,
		page: input.page,
		pages: Math.max(1, Math.ceil(total / input.limit)),
		total,
	};
}

/** Total items + backpack size for the header. */
export async function inventorySummary(userId: Id) {
	const [total, held] = await Promise.all([
		InventoryItemModel.countDocuments({ userId }),
		// Copies a game, a giveaway, the lottery or a mystery box holds.
		BankItemModel.countDocuments({ deleted: false, locked: true, userId }),
	]);
	return { held, total };
}

/* --------------------------------- inspect -------------------------------- */

/** The viewer owns the copy and has the item in their collection book. */
const inOwnBook = async (
	{ itemId, userId }: { itemId: Id; userId: Id },
	viewer: HistoryViewer | null
): Promise<boolean> =>
	isOwn(userId, viewer) &&
	(await CollectionSlotModel.exists({ itemId, userId })) !== null;

/** `refusals` when the item has some; a present does not tell them. */
function refusalsOf(item: Parameters<typeof moveRefusals>[0]) {
	const refusals = moveRefusals(item);
	return refusals ? { refusals } : {};
}

export async function inspectItem(
	inventoryId: Id,
	viewer: HistoryViewer | null = null
) {
	const row = await InventoryItemModel.findById(inventoryId).lean();
	if (!row) {
		return null;
	}
	const item = await StoreItemModel.findById(row.itemId).lean();
	if (!item) {
		return null;
	}
	const styled = { items: [item], ownerId: row.userId };
	const [marks] = await copyMarks([row], viewer, styled);
	const hidden = hidesItem(marks?.wrap);
	const view = presentView(toItemDefView(item as StoreItemLike), marks?.wrap);
	const inBook = !hidden && (await inOwnBook(row, viewer));
	return {
		actions: {
			equipSlots: slotsForType(view.type),
			marketLocked: staysWithOwner(view),
			preview: isPreviewableType(view.type),
			primary: hidden || isGiftWrap(view) ? null : primaryAction(view),
			...(hidden ? {} : refusalsOf(item)),
			sellable: !hidden && isSellable(item),
			sellPrice: hidden ? 0 : sellPrice(item, row.paidPrice),
		},
		details: itemDetails(item as StoreItemLike, row as DetailsCopy, viewer),
		item: {
			...view,
			count: 1,
			favourite: row.favourite,
			gift: marks?.gift ?? null,
			head: marks?.head ?? null,
			id: String(row._id),
			...(inBook ? { inBook } : {}),
			level: marks?.level ?? null,
			paint: marks?.paint ?? null,
			serial: marks?.serial ?? null,
			styles: marks?.styles ?? null,
			...(marks?.titleKey ? { titleKey: marks.titleKey } : {}),
			titleSize: marks?.titleSize ?? null,
			unusual: marks?.unusual ?? null,
			wear: marks?.wear ?? null,
			wrap: marks?.wrap ?? null,
			...newMark(row, row.userId, viewer),
		} satisfies InventoryRow,
		ownerId: String(row.userId),
	};
}
