// The copies a casino round held, as a feed post stores them (#840). A held
// row (BankItem) keeps the item and serial after the copy moved on.
import { isBountyHeadType } from "@hype/contracts/bounty-head-item";
import { unusualView } from "@hype/contracts/unusual-effect-list";
import { BankItemModel, type mongoose, StoreItemModel } from "@hype/db";

import {
	groupRefs,
	POST_ITEMS_KEPT,
	type PostItemRef,
	type PostItemsPayload,
} from "./item-refs";

type ObjectIdT = mongoose.Types.ObjectId;
type Session = mongoose.ClientSession | null | undefined;

/** Rows one event looks at, the priciest first, to find its few items. */
export const HELD_ROWS_MAX = 200;

/** A row a round keeps of one held copy. */
export interface HeldRow {
	bankItemId: ObjectIdT;
	price?: number | null;
}

/** What a held row carries of its copy. */
interface HeldCopy {
	itemId: unknown;
	serial?: number | null;
	unusual?: number | null;
	wrap?: unknown;
}

/**
 * What a post stores of a held copy. A present is stored by its serial alone,
 * and not at all without one: the post must not say what is in it.
 */
export function itemRefOf(held: HeldCopy): PostItemRef | null {
	const serial = held.serial ? { serial: held.serial } : null;
	if (held.wrap) {
		return serial;
	}
	const effect = unusualView(held.unusual)?.name;
	return { ...(effect && { effect }), itemId: String(held.itemId), ...serial };
}

/** The items among `itemIds` whose copies each look different: heads (#52). */
async function headItems(
	itemIds: readonly string[],
	session: Session
): Promise<ReadonlySet<string>> {
	const defs = await StoreItemModel.find({ _id: { $in: itemIds } })
		.select("type")
		.session(session ?? null)
		.lean<{ _id: ObjectIdT; type?: string }[]>();
	return new Set(
		defs.flatMap(({ _id, type }) => (isBountyHeadType(type) ? String(_id) : []))
	);
}

/**
 * Reads the copies behind `rows` in one go. The result gives the refs of any
 * of these rows, in their order: several of one item are one ref.
 */
export async function heldRefs(
	rows: readonly HeldRow[],
	session?: Session
): Promise<(some: readonly HeldRow[]) => PostItemRef[]> {
	if (rows.length === 0) {
		return () => [];
	}
	const held = await BankItemModel.find({
		_id: { $in: rows.map((row) => row.bankItemId) },
	})
		.select("itemId serial unusual wrap")
		.session(session ?? null)
		.lean();
	const heads = await headItems(
		[...new Set(held.map((row) => String(row.itemId)))],
		session
	);
	const refs = new Map(held.map((row) => [String(row._id), itemRefOf(row)]));
	return (some) =>
		groupRefs(
			some.flatMap((row) => refs.get(String(row.bankItemId)) ?? []),
			heads
		).slice(0, POST_ITEMS_KEPT);
}

/** What a pot held, and the item of it the house took. */
export interface Pot {
	houseCut?: { bankItemId: ObjectIdT } | null;
	rows: readonly HeldRow[];
}

/** The items the winner of a pot got, or null when their rows are gone. */
export async function potItems(
	{ houseCut, rows }: Pot,
	session?: Session
): Promise<PostItemsPayload | null> {
	const cut = String(houseCut?.bankItemId);
	const won = rows
		.filter((row) => String(row.bankItemId) !== cut)
		.sort((a, b) => (b.price ?? 0) - (a.price ?? 0));
	const top = won.slice(0, HELD_ROWS_MAX);
	const itemRefs = (await heldRefs(top, session))(top);
	return itemRefs.length > 0 ? { itemRefs, itemTotal: won.length } : null;
}
