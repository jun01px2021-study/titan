// Read side of the inventory package (inventory grid, inspect).
// Collection book: ./collection-book.ts; loadout view: ./loadout.ts; trading
// cards: ./card-list.ts.
import { isBountyHeadType } from "@hype/contracts/bounty-head-item";
import { isKeepsakeItem } from "@hype/contracts/item-schema";
import {
	BankItemModel,
	CollectionSlotModel,
	InventoryItemModel,
	type mongoose,
	StoreItemModel,
} from "@hype/db";
import { headsOnCopies } from "../bounty-heads/view";
import { copyHold, loadOwnerHold } from "../market/item-hold";
import { moveRefusals, withHold } from "../market/item-refusals";
import { staysWithOwner } from "../medals/locked";
import { withoutBroken } from "./broken";
import {
	type ItemDefView,
	isPreviewableType,
	primaryAction,
	type StoreItemLike,
	sellPrice,
	slotsForItem,
	toItemDefView,
} from "./catalog";
import { type CatalogItem, storeCatalog } from "./catalog-cache";
import { ownBookOf } from "./collection-sections";
import {
	type CopyMarks,
	copyMarks,
	isGiftWrap,
	ownWords,
	shownMarks,
	withRolledName,
} from "./copy-marks";
import { type CopyRow, classCopies, copyRows, type PageRow } from "./copy-rows";
import { sourceOfCopy } from "./found/known-source";
import { cmpId, compareDefs, idDirection } from "./grid-order";
import type { HistoryViewer } from "./history-players";
import { type DetailsCopy, itemDetails, type OwnState } from "./item-details";
import { BOOK_REF } from "./item-gateway-book";
import { keptMaps } from "./kept-maps";
import { oid } from "./owned-counts";
import { type PageFilters, pageDefs } from "./page-filters";
import { hiddenPresents, hidesItem, presentView } from "./present-view";
import {
	type UnusualStack,
	unusualStacks,
	withoutStacks,
} from "./unusual-stacks";
import { isWorn } from "./worn-now";
import {
	insideLevel,
	listedCopies,
	ownPresents,
	type WrappedStack,
	wrappedRow,
} from "./wrapped-stacks";

type ObjectId = mongoose.Types.ObjectId;
type Id = string | ObjectId;

export { RARITY_HIGH_FIRST } from "./grid-order";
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

interface OwnedDef {
	count: number;
	effect?: number | null; // The effect of a stack of Unusual copies (#1724).
	favourite?: boolean; // Known for those stacks and presents only.
	firstId: string; // Oldest copy (`_id` of the grouped row).
	item: CatalogItem;
	shiny?: boolean; // A stack of Shiny copies (#313).
	wrapped?: WrappedStack; // Presents the viewer wrapped (#1778).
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

/** The stacks of Unusual and Shiny copies (./unusual-stacks.ts) next to the plain ones. */
async function stackDefs(stacks: readonly UnusualStack[]): Promise<OwnedDef[]> {
	const catalog = await storeCatalog(stacks.map((stack) => stack.itemId));
	return stacks.flatMap((stack) => {
		const item = catalog.get(stack.itemId);
		return item ? [{ ...stack, item }] : [];
	});
}

/** The presents the viewer wrapped (./wrapped-stacks.ts), next to the plain copies. */
async function wrappedDefs(
	stacks: readonly WrappedStack[]
): Promise<OwnedDef[]> {
	const catalog = await storeCatalog(stacks.map((stack) => stack.itemId));
	return stacks.flatMap((wrapped) => {
		const item = catalog.get(wrapped.itemId);
		const firstId = String(wrapped.first._id);
		return item ? [{ ...wrapped, firstId, item, wrapped }] : [];
	});
}

interface PageQuery {
	match: Record<string, unknown>;
	order: number;
	skip: number;
	take: number;
}

/**
 * The presents `ids` on top of a page, newest first, as rows with what is
 * inside (hidden later), and the part of the page left for the rest.
 */
async function presentRows(
	ids: ObjectId[],
	q: PageQuery
): Promise<{ rest: PageQuery; rows: PageRow[] }> {
	const skip = Math.max(0, q.skip - ids.length);
	const end = Math.max(0, q.skip + q.take - ids.length);
	const rest = { ...q, skip, take: end - skip };
	if (q.skip >= ids.length) {
		return { rest, rows: [] };
	}
	const copies = await classCopies(
		{ _id: { $in: ids }, userId: q.match.userId },
		null,
		-1,
		q.skip,
		q.take
	);
	const catalog = await storeCatalog(
		copies.map(({ itemId }) => String(itemId))
	);
	return { rest, rows: copyRows(copies, catalog) };
}

/**
 * Grouped mode: one row per definition, Unusual effect and Shiny mark, and one for the
 * presents with that inside, identified by its oldest copy. `q.match` finds
 * the plain copies.
 */
async function groupedPage(
	defs: OwnedDef[],
	q: PageQuery
): Promise<{ rows: PageRow[]; total: number }> {
	const dir = idDirection(q.order);
	defs.sort(
		(a, b) =>
			compareDefs(q.order, a.item, b.item) || cmpId(a.firstId, b.firstId) * dir
	);
	const page = defs.slice(q.skip, q.skip + q.take);
	const favourites = new Set<string>();
	const plain = page.filter((d) => d.favourite === undefined);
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
	const rows = page.map((d) =>
		d.wrapped
			? wrappedRow(d.wrapped, d.item)
			: {
					bountyHead: heads.get(d.firstId) ?? null,
					count: d.count,
					favourite: d.favourite ?? favourites.has(d.item.id),
					id: d.firstId,
					item: d.item,
					shiny: d.shiny,
					unusual: d.effect ?? null,
				}
	);
	return { rows, total: defs.length };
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
	const presents = await hiddenPresents(owner, input, viewer);
	const base: Record<string, unknown> & { userId: ReturnType<typeof oid> } = {
		...presents.match,
		...(input.tradable ? await withoutBroken(owner) : {}),
		userId: owner,
	};
	// Quick sell / quick delete only show unfavourited items with a price.
	if (input.mode === "sell" || input.mode === "delete") {
		base.favourite = false;
	}
	if (input.unseen) {
		base.unseen = true;
	}
	const { facets, match } = await keptMaps(base, input);
	// An Unusual (#1724) or Shiny (#313) copy never counts as one of the plain
	// ones, and neither does a present (#1778).
	const [stacks, own] = await Promise.all([
		unusualStacks(match, null),
		ownPresents(match, input, viewer),
	]);
	const plain = withoutStacks(match, [...stacks, ...own.wrapped]);
	const [{ defs: plainDefs, orphans }, unusual, wrapped] = await Promise.all([
		ownedDefs(plain),
		stackDefs(stacks),
		wrappedDefs(own.listed),
	]);
	const owned = [...plainDefs, ...unusual, ...wrapped];
	const defs = pageDefs(owned, input);
	const grouped = input.mode === "group";
	const { rest, rows: top } = await presentRows(presents.onTop, {
		match: grouped ? plain : listedCopies(match, input, stacks, own),
		order: input.order,
		skip: (input.page - 1) * input.limit,
		take: input.limit,
	});
	const found = grouped
		? await groupedPage(defs, rest)
		: await copiesPage(defs, {
				...rest,
				filtered: orphans || defs.length < owned.length,
			});
	const rows = [...top, ...found.rows];
	const total = presents.onTop.length + found.total;
	const styled = { items: rows.map((row) => row.item), ownerId: owner };
	const marks = await copyMarks(rows, viewer, grouped ? null : styled);
	const items: InventoryRow[] = rows.map((row, index) => ({
		...withRolledName(
			presentView(toItemDefView(row.item), marks[index]?.wrap),
			marks[index]
		),
		count: row.count,
		favourite: row.favourite,
		id: row.id,
		...(ownBook?.collected.has(row.item.id) && !hidesItem(marks[index]?.wrap)
			? { inBook: true }
			: {}),
		...shownMarks(marks[index]),
		...insideLevel(row, marks[index]?.wrap),
		...newMark(row, userId, viewer),
	}));
	return {
		...(input.facets ? { facets: await facets(owned, presents.count) } : {}),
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
		// Copies a game, a giveaway, the lottery or a mystery box holds. The ones
		// in the player's own collection book are not among them (#1821).
		BankItemModel.countDocuments({
			deleted: false,
			locked: true,
			"lockRef.refType": { $ne: BOOK_REF },
			userId,
		}),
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

/** The delete lock, and `refusals` when there are some; a present tells neither. */
function refusalsOf(
	item: Parameters<typeof moveRefusals>[0],
	hold: Parameters<typeof withHold>[1]
) {
	const refusals = withHold(moveRefusals(item), hold, true);
	return { keepsake: isKeepsakeItem(item), ...(refusals && { refusals }) };
}

/** How a copy was earned, its hold (#483) and whether it is worn, for its owner only. */
async function ownState(
	row: { heldUntil?: Date | null } & Parameters<typeof isWorn>[0],
	viewer: HistoryViewer | null
): Promise<OwnState> {
	if (!isOwn(row.userId, viewer)) {
		return { hold: null, worn: false };
	}
	const [earned, hold, worn] = await Promise.all([
		sourceOfCopy(row._id, row.userId),
		loadOwnerHold(row.userId),
		isWorn(row),
	]);
	return { earned, hold: copyHold(hold, row), worn };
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
	const view = withRolledName(
		presentView(toItemDefView(item as StoreItemLike), marks?.wrap),
		marks
	);
	const inBook = !hidden && (await inOwnBook(row, viewer));
	const own = await ownState(row, viewer);
	return {
		actions: {
			equipSlots: slotsForItem(view),
			marketLocked: staysWithOwner(view),
			preview: isPreviewableType(view.type),
			primary: hidden || isGiftWrap(view) ? null : primaryAction(view),
			...(hidden ? {} : refusalsOf(item, own.hold)),
			sellable: !hidden && sellPrice(item, row.paidPrice) > 0,
			sellPrice: hidden ? 0 : sellPrice(item, row.paidPrice),
		},
		details: await itemDetails(
			item as StoreItemLike,
			row as DetailsCopy,
			viewer,
			own
		),
		item: {
			...view,
			count: 1,
			...ownWords(marks),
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
