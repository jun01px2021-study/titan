// Item tiles on a system post (#840). A post about items (rare finds, a
// lottery contribution, the pool a lottery winner took, a won coinflip or
// jackpot, a giveaway's prizes) shows the items themselves under its headline,
// not only how many there were.
//
// The payload stores which items and how many there were (./item-refs.ts). The
// names, pictures and links are read here with the page of posts, in one
// batch, by the rules of an item in a text (../core/item-links.ts): a Gift
// Wrap present stays a present, and a copy in a private inventory shows only
// what kind of item it is. Older finds hold only names: a name that one item
// alone has finds that item. Posts that hold only a count keep their text.
import type { BountyHead } from "@hype/contracts/bounty-head";
import { itemTargetHref } from "@hype/contracts/item-mentions";
import { DELETED, type mongoose, StoreItemModel } from "@hype/db";

import {
	type CopyState,
	copyHeads,
	copyStates,
	type LinkedItem,
	loadDefinitions,
	PRESENT,
} from "../core/item-links";
import { isObjectIdString } from "./ids";
import {
	countOf,
	POST_ITEMS_KEPT,
	POST_ITEMS_SHOWN,
	type PostItemRef,
} from "./item-refs";

/** A ref as read from a payload; an older find has only name and quality. */
export interface StoredRef extends PostItemRef {
	name?: string;
	quality?: string;
}

export interface StoredItems {
	itemRefs: StoredRef[];
	itemTotal: number;
}

/** One tile, as the site's item card takes it (ItemCardProps). */
export interface PostItem {
	/** How many of it the post is about, when several. */
	count?: number;
	fn: string;
	/** Whose head this Bounty Head copy is (#52): its picture. */
	head?: BountyHead;
	/** The page it opens. */
	href: string;
	/** The definition; empty for a present. */
	id: string;
	image: string;
	name: string;
	quality: string;
	type: string;
}

/** What a post shows under its headline: the tiles and how many more. */
export interface PostItems {
	list: PostItem[];
	more: number;
}

/** What the refs of a page of posts point at. */
export interface PostItemLookup {
	copies: ReadonlyMap<string, CopyState>;
	definitions: ReadonlyMap<string, LinkedItem>;
	/** The heads among the copies, by serial. */
	heads?: ReadonlyMap<string, BountyHead>;
}

const wholeNumber = (value: unknown): number =>
	typeof value === "number" && Number.isSafeInteger(value) ? value : 0;

function refOf(raw: unknown): StoredRef[] {
	const row = (raw ?? {}) as Record<string, unknown>;
	const count = wholeNumber(row.count);
	const serial = wholeNumber(row.serial);
	const known = {
		...(count > 1 && { count }),
		...(serial && { serial }),
	};
	if (typeof row.itemId === "string" && isObjectIdString(row.itemId)) {
		return [{ ...known, itemId: row.itemId }];
	}
	if (typeof row.name === "string" && typeof row.quality === "string") {
		return [{ ...known, name: row.name, quality: row.quality }];
	}
	return serial ? [known] : [];
}

const amount = (rows: readonly { count?: number }[]): number =>
	rows.reduce((sum, row) => sum + countOf(row), 0);

/** The items a stored payload names, or null when it names none. */
export function storedItems(payloadRaw: unknown): StoredItems | null {
	const p = (payloadRaw ?? {}) as Record<string, unknown>;
	// A rare find lists its items; a legacy lottery post counts them there.
	const [rows, total] = Array.isArray(p.itemRefs)
		? [p.itemRefs, p.itemTotal]
		: [p.items, p.total];
	if (!Array.isArray(rows)) {
		return null;
	}
	const itemRefs = rows.flatMap(refOf).slice(0, POST_ITEMS_KEPT);
	return itemRefs.length > 0
		? { itemRefs, itemTotal: Math.max(wholeNumber(total), amount(itemRefs)) }
		: null;
}

const catalogHref = (itemId: string) =>
	itemTargetHref({ place: "catalog", ref: itemId });

const tile = (item: LinkedItem, href: string, count = 1): PostItem => ({
	...(count > 1 && { count }),
	fn: item.fn,
	...(item.head && { head: item.head }),
	href,
	id: item.id,
	image: item.image,
	name: item.name,
	quality: item.quality,
	type: item.type,
});

/** The tile of one item, or null when it may not or cannot be shown. */
function tileOf(ref: PostItemRef, lookup: PostItemLookup): PostItem | null {
	const serial = ref.serial ? String(ref.serial) : "";
	const copy = lookup.copies.get(serial);
	const copyHref = itemTargetHref({ place: "copy", ref: serial });
	if (copy?.wrapped) {
		return copy.privateOwner ? null : tile(PRESENT, copyHref);
	}
	const item = lookup.definitions.get(ref.itemId ?? copy?.itemId ?? "");
	if (!item) {
		return null;
	}
	// Who holds a copy in a private inventory is theirs to say: its tile opens
	// the item's catalog page, not the copy's, and shows no head taken.
	return copy && !copy.privateOwner
		? tile({ ...item, head: lookup.heads?.get(serial) }, copyHref)
		: tile(item, catalogHref(item.id), ref.count);
}

/** Copies of one item as one tile. A present and a head are each their own. */
function groupTiles(tiles: readonly PostItem[]): PostItem[] {
	const groups = new Map<string, PostItem>();
	for (const next of tiles) {
		const key = next.id && !next.head ? next.id : `${next.href} ${groups.size}`;
		const same = groups.get(key);
		groups.set(
			key,
			same
				? { ...same, count: amount([same, next]), href: catalogHref(same.id) }
				: next
		);
	}
	return [...groups.values()];
}

/** The tiles of one post; an item that cannot be shown counts as "more". */
export function postItemsOf(
	stored: StoredItems,
	lookup: PostItemLookup
): PostItems | null {
	const list = groupTiles(
		stored.itemRefs.flatMap((ref) => tileOf(ref, lookup) ?? [])
	).slice(0, POST_ITEMS_SHOWN);
	return list.length > 0
		? { list, more: Math.max(0, stored.itemTotal - amount(list)) }
		: null;
}

const nameKey = (name: string, quality: string) => `${quality} ${name}`;

/**
 * The items of older finds, which stored a name and a quality, by nameKey.
 * A name that several items share names none of them.
 */
async function itemsByName(
	refs: readonly StoredRef[]
): Promise<ReadonlyMap<string, string>> {
	const names = new Set(refs.flatMap(({ name }) => name ?? []));
	if (names.size === 0) {
		return new Map();
	}
	const defs = await StoreItemModel.find({ name: { $in: [...names] } })
		.select("name quality")
		.lean<{ _id: mongoose.Types.ObjectId; name: string; quality?: string }[]>();
	const byKey = Map.groupBy(defs, ({ name, quality }) =>
		nameKey(name, quality ?? "Common")
	);
	return new Map(
		[...byKey].flatMap(([key, [only, ...others]]) =>
			only && others.length === 0 ? [[key, String(only._id)] as const] : []
		)
	);
}

/** The ref with its item found by name, when it stored only that. */
function namedRef(
	ref: StoredRef,
	byName: ReadonlyMap<string, string>
): StoredRef {
	const itemId =
		ref.name && ref.quality && byName.get(nameKey(ref.name, ref.quality));
	return itemId ? { ...ref, itemId } : ref;
}

interface StoredPost {
	_id: unknown;
	deleted?: number;
	payload?: unknown;
}

/**
 * The item tiles of a page of posts, by post id: a few indexed queries for
 * the whole page, none for a page without items. A removed post has none.
 */
export async function loadPostItems(
	posts: readonly StoredPost[]
): Promise<Map<string, PostItems>> {
	const stored = new Map<string, StoredItems>();
	for (const post of posts) {
		const items =
			(post.deleted ?? 0) === DELETED.visible
				? storedItems(post.payload)
				: null;
		if (items) {
			stored.set(String(post._id), items);
		}
	}
	const out = new Map<string, PostItems>();
	if (stored.size === 0) {
		return out;
	}
	const byName = await itemsByName(
		[...stored.values()].flatMap((items) => items.itemRefs)
	);
	for (const items of stored.values()) {
		items.itemRefs = items.itemRefs.map((ref) => namedRef(ref, byName));
	}
	const refs = [...stored.values()].flatMap((items) => items.itemRefs);
	const copies = await copyStates([
		...new Set(refs.flatMap((ref) => (ref.serial ? String(ref.serial) : []))),
	]);
	const definitions = await loadDefinitions(
		new Set(
			refs.flatMap(
				(ref) => ref.itemId ?? copies.get(String(ref.serial))?.itemId ?? []
			)
		)
	);
	const heads = await copyHeads(copies, definitions);
	for (const [id, items] of stored) {
		const shown = postItemsOf(items, { copies, definitions, heads });
		if (shown) {
			out.set(id, shown);
		}
	}
	return out;
}
