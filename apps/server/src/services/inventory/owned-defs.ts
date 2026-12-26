// What a player owns, one entry per item definition: the plain copies, the
// stacks of Unusual and Shiny ones and the presents they wrapped, for the
// inventory list (./queries.ts).
import { InventoryItemModel, type mongoose } from "@hype/db";

import { type CatalogItem, storeCatalog } from "./catalog-cache";
import type { HistoryViewer } from "./history-players";
import { oid } from "./owned-counts";
import type { PageFilters } from "./page-filters";
import {
	type UnusualStack,
	unusualStacks,
	withoutStacks,
} from "./unusual-stacks";
import { ownPresents, type WrappedStack } from "./wrapped-stacks";

type ObjectId = mongoose.Types.ObjectId;

export interface OwnedDef {
	count: number;
	effect?: number | null; // The effect of a stack of Unusual copies (#1724).
	favourite?: boolean; // Known for those stacks and presents only.
	firstId: string; // Oldest copy (`_id` of the grouped row).
	item: CatalogItem;
	shiny?: boolean; // A stack of Shiny copies (#313).
	wrapped?: WrappedStack; // Presents the viewer wrapped (#1778).
}

interface OwnedRow {
	_id: ObjectId;
	firstId: ObjectId;
	n: number;
}

/**
 * Copies per item definition for one owner. `$group` on `itemId` / `_id` only,
 * so it is answered from the {userId, itemId, _id} (or {userId, favourite,
 * itemId, _id}) index without reading a document.
 */
const ownedRows = (match: Record<string, unknown>) =>
	InventoryItemModel.aggregate<OwnedRow>([
		{ $match: match },
		{ $group: { _id: "$itemId", firstId: { $min: "$_id" }, n: { $sum: 1 } } },
	]).exec();

/**
 * `all` without the marked copies, which have stacks of their own. Most
 * players have none; else only the items with such a copy are counted again.
 */
async function plainRows(
	all: OwnedRow[],
	plain: Record<string, unknown>,
	marked: readonly { itemId: string }[]
): Promise<OwnedRow[]> {
	const again = new Set(marked.map((stack) => stack.itemId));
	if (again.size === 0) {
		return all;
	}
	const counted = await ownedRows({
		$and: [plain, { itemId: { $in: [...again].map(oid) } }],
	});
	return [...all.filter((row) => !again.has(String(row._id))), ...counted];
}

async function plainDefs(
	rows: readonly OwnedRow[]
): Promise<{ defs: OwnedDef[]; orphans: boolean }> {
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

/**
 * Everything `match` finds, per definition. An Unusual (#1724) or Shiny (#313)
 * copy never counts as one of the plain ones, and neither does a present
 * (#1778). The plain copies are counted while the marked ones are looked up:
 * one wait instead of two (#1459).
 */
export async function ownedStacks(
	match: Record<string, unknown> & { userId: ObjectId },
	input: PageFilters,
	viewer: HistoryViewer | null
) {
	const [all, stacks, own] = await Promise.all([
		ownedRows(match),
		unusualStacks(match, null),
		ownPresents(match, input, viewer),
	]);
	const marked = [...stacks, ...own.wrapped];
	/** Finds the plain copies only. */
	const plain = withoutStacks(match, marked);
	const [{ defs, orphans }, unusual, wrapped] = await Promise.all([
		plainRows(all, plain, marked).then(plainDefs),
		stackDefs(stacks),
		wrappedDefs(own.listed),
	]);
	return {
		orphans,
		own,
		owned: [...defs, ...unusual, ...wrapped],
		plain,
		stacks,
	};
}
