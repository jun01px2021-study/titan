// The copies a casino round holds, as a feed post stores them (#840). A held
// row (BankItem) keeps the item and serial after the copy moved on.
import { isBountyHeadType } from "@hype/contracts/bounty-head-item";
import { unusualView } from "@hype/contracts/unusual-effect-list";
import { BankItemModel, type mongoose, StoreItemModel } from "@hype/db";

import { shinyMark } from "../inventory/shiny";
import { groupRefs, POST_ITEMS_KEPT, type PostItemRef } from "./item-refs";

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
	shiny?: boolean | null;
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
	return {
		...(effect && { effect }),
		itemId: String(held.itemId),
		...serial,
		...shinyMark(held.shiny),
	};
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
		.select("itemId serial shiny unusual wrap")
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
