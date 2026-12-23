// The item picker of the casino games (lottery, giveaways): a player's
// stakeable inventory rows in pages, by name, with a search over all of them
// (issue #680: an inventory can hold more items than one list should send).
// The order is by item (name, then price, then id), newest copy first, so a
// page is found from the player's item counts and only its own rows are read.
import { itemSearchMatcher, itemSearchText } from "@hype/contracts/item-search";
import {
	GIVEAWAY_RULES,
	InventoryItemModel,
	mongoose,
	StoreItemModel,
} from "@hype/db";
import {
	cursorPage,
	decodeCursor,
	InvalidCursorError,
} from "@hype/db/lib/pagination";
import { inventoryCopies, withCopy } from "../inventory/item-copies";
import { stakeableFilter } from "../inventory/stakeable";
import { medalItemIds } from "../medals/locked";
import { cleanItemText, type ItemView, itemViewsOf } from "./common";
import type { ObjectId } from "./types";

const { ObjectId: Oid } = mongoose.Types;
const byName = new Intl.Collator("en");

interface Row {
	_id: ObjectId;
	itemId: ObjectId;
}

interface ItemCount {
	count: number;
	itemId: ObjectId;
}

/** The player's items with how many copies of each, in the picker's order. `keep`: an item to keep though none is left (the cursor's). */
async function itemCounts(
	userId: string,
	search: string | undefined,
	keep?: ObjectId
): Promise<ItemCount[]> {
	const counts = await InventoryItemModel.aggregate<{
		_id: ObjectId;
		count: number;
	}>([
		{ $match: stakeableFilter(new Oid(userId), await medalItemIds()) },
		{ $group: { _id: "$itemId", count: { $sum: 1 } } },
	]);
	if (keep && !counts.some((c) => c._id.equals(keep))) {
		counts.push({ _id: keep, count: 0 });
	}
	const defs = await StoreItemModel.find(
		{ _id: { $in: counts.map((c) => c._id) } },
		{ name: 1, price: 1, quality: 1 }
	).lean();
	const byId = new Map(defs.map((d) => [String(d._id), d]));
	const found = itemSearchMatcher(search);
	return counts
		.map((c) => {
			const def = byId.get(String(c._id));
			return {
				count: c.count,
				itemId: c._id,
				name: cleanItemText(def?.name) || "Unknown item",
				price: def?.price ?? 0,
				quality: def?.quality ?? "Common",
			};
		})
		.filter((item) => keep?.equals(item.itemId) || found(itemSearchText(item)))
		.sort(
			(a, b) =>
				byName.compare(a.name, b.name) ||
				b.price - a.price ||
				String(a.itemId).localeCompare(String(b.itemId))
		);
}

const totalOf = (counts: readonly ItemCount[]) =>
	counts.reduce((sum, c) => sum + c.count, 0);

/** The first items of `counts` that hold more than `limit` copies together (all of them when they do not). */
function upTo(counts: readonly ItemCount[], limit: number): ItemCount[] {
	let sum = 0;
	const end = counts.findIndex((c) => {
		sum += c.count;
		return sum > limit;
	});
	return end === -1 ? [...counts] : counts.slice(0, end + 1);
}

/** Rows of the given items in their order, newest copy first. */
async function rowsOf(
	userId: string,
	items: readonly ItemCount[],
	after?: Row
): Promise<Row[]> {
	const rows = await InventoryItemModel.find(
		{
			...stakeableFilter(userId),
			itemId: { $in: items.map((i) => i.itemId) },
			...(after
				? {
						$or: [
							{ itemId: { $ne: after.itemId } },
							{ _id: { $lt: after._id } },
						],
					}
				: {}),
		},
		{ itemId: 1 }
	)
		.sort({ _id: -1 })
		.lean<Row[]>();
	const rank = new Map(items.map((item, i) => [String(item.itemId), i]));
	const rankOf = (row: Row) => rank.get(String(row.itemId)) ?? 0;
	// A stable sort: the copies of an item stay newest first.
	return rows.sort((a, b) => rankOf(a) - rankOf(b));
}

/** Each of `rows` as its owner `userId` sees that copy, in the order of `rows`. */
async function viewsInOrder(
	rows: readonly Row[],
	userId: string
): Promise<ItemView[]> {
	const [views, copies] = await Promise.all([
		itemViewsOf(rows),
		inventoryCopies(
			rows.map((row) => row._id),
			userId
		),
	]);
	const byId = new Map(views.map((v) => [v.id, v]));
	return rows.flatMap((row) => {
		const view = byId.get(String(row._id));
		return view ? withCopy(view, copies.get(view.id)) : [];
	});
}

function cursorRow(cursor: string | undefined): Row | undefined {
	if (!cursor) {
		return;
	}
	const at = decodeCursor(cursor);
	if (!(at && typeof at.value === "string" && Oid.isValid(at.value))) {
		throw new InvalidCursorError();
	}
	return { _id: new Oid(at.id), itemId: new Oid(at.value) };
}

/** One page of the items `userId` can stake; `total` (all that match) comes with the first page. */
export async function stakeablePage(
	userId: string,
	query: { cursor?: string; limit: number; search?: string }
): Promise<{ items: ItemView[]; nextCursor: string | null; total?: number }> {
	const after = cursorRow(query.cursor);
	const counts = await itemCounts(userId, query.search, after?.itemId);
	let items: ItemCount[];
	if (after) {
		const at = counts.findIndex((c) => c.itemId.equals(after.itemId));
		// Some copies of the cursor's item are behind us, so its count says little.
		items = [
			...counts.slice(at, at + 1),
			...upTo(counts.slice(at + 1), query.limit),
		];
	} else {
		items = upTo(counts, query.limit);
	}
	const page = cursorPage(
		await rowsOf(userId, items, after),
		query.limit,
		(row) => ({ id: row._id, v: String(row.itemId) })
	);
	return {
		items: await viewsInOrder(page.items, userId),
		nextCursor: page.nextCursor,
		...(after ? {} : { total: totalOf(counts) }),
	};
}

/** Copies that look the same but for their number. */
interface StakeGroup {
	ids: string[];
	item: ItemView;
	/** The number of each copy of `ids`; absent when none of them has one. */
	serials?: (number | null)[];
}

/** Equal for two copies that differ only in their id and number. */
const lookOf = ({ id: _id, serial: _serial, ...look }: ItemView): string =>
	JSON.stringify(look);

const serialsOf = (views: readonly ItemView[]): Pick<StakeGroup, "serials"> =>
	views.some((v) => v.serial)
		? { serials: views.map((v) => v.serial ?? null) }
		: {};

/**
 * Everything that matches, for "Select all": copies that look the same once,
 * with the ids of all of them, item by item in the order of the pages. A copy
 * with an effect, a level or a gift of its own is a group of its own. At most
 * as many ids as a giveaway can hold (the most any of these games takes).
 */
export async function stakeableGroups(
	userId: string,
	search?: string
): Promise<{ groups: StakeGroup[]; total: number }> {
	const max = GIVEAWAY_RULES.maxItems;
	const counts = await itemCounts(userId, search);
	const rows = (await rowsOf(userId, upTo(counts, max))).slice(0, max);
	const looks = new Map<string, ItemView[]>();
	for (const view of await viewsInOrder(rows, userId)) {
		const look = lookOf(view);
		const list = looks.get(look);
		if (list) {
			list.push(view);
		} else {
			looks.set(look, [view]);
		}
	}
	return {
		groups: [...looks.values()].flatMap((views) => {
			const [item] = views;
			return item
				? { ids: views.map((v) => v.id), item, ...serialsOf(views) }
				: [];
		}),
		total: totalOf(counts),
	};
}
