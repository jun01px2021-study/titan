// The items of a system post (#840, #1708). A post about items (rare finds, a
// lottery contribution, the pool a lottery winner took, a won coinflip or
// jackpot, a giveaway's prizes, a trade) shows the best of them as its picture
// and lists the others, the best quality first.
//
// The payload stores which items and how many there were (./item-refs.ts). The
// names, pictures and links are read here with the page of posts, in one
// batch, by the rules of an item in a text (../core/item-links.ts): a Gift
// Wrap present stays a present, and a copy in a private inventory shows only
// what kind of item it is. A copy anybody may see brings its own marks: whose
// head it is, its Unusual effect, the wear of a weapon. An Unusual find names
// its effect itself (#1621), so it shows for a copy that is gone or private
// too. Older finds and trades hold only names: a name that one item alone has
// finds that item. Posts that hold only a count keep their text.
import type { BountyHead } from "@hype/contracts/bounty-head";
import { PRESENT_NAME } from "@hype/contracts/gift-wrap";
import { qualityRankOf } from "@hype/contracts/item-history";
import { itemTargetHref } from "@hype/contracts/item-mentions";
import { unusualByName } from "@hype/contracts/unusual-effect-list";
import type { UnusualEffectView } from "@hype/contracts/unusual-effects";
import type { WeaponWear } from "@hype/contracts/weapon-wear";
import {
	DELETED,
	InventoryItemModel,
	type mongoose,
	StoreItemModel,
} from "@hype/db";

import {
	type CopyState,
	copyStates,
	type LinkedItem,
	loadDefinitions,
	PRESENT,
} from "../core/item-links";
import {
	type CopyMarks,
	copyMarks,
	type MarkRead,
} from "../inventory/copy-marks";
import { isObjectIdString } from "./ids";
import { countOf, POST_ITEMS_KEPT, type PostItemRef } from "./item-refs";

/** A ref as read from a payload; an older find or trade has only its name. */
export interface StoredRef extends PostItemRef {
	/** The name of the Unusual effect it was found with. */
	effect?: string;
	name?: string;
	quality?: string;
}

export interface StoredItems {
	itemRefs: StoredRef[];
	itemTotal: number;
}

/** One tile, as the site's item card takes it (ItemCardProps). */
export interface PostItem {
	/** `name` with its colour codes, when it has any (#1534). */
	colouredName?: string;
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
	/** The copy, when the post is about one that anybody may see. */
	serial?: number;
	type: string;
	/** The effect of an Unusual title (#1449). */
	unusual?: UnusualEffectView;
	/** Durability left of a weapon kept in MvM (#1599). */
	wear?: WeaponWear;
}

/** What a post shows of its items: the best first, and how many more. */
export interface PostItems {
	list: PostItem[];
	more: number;
}

/** What the refs of a page of posts point at. */
export interface PostItemLookup {
	copies: ReadonlyMap<string, CopyState>;
	definitions: ReadonlyMap<string, LinkedItem>;
	/** What only the copy says of itself, by serial. */
	marks?: ReadonlyMap<string, CopyMarks>;
}

const wholeNumber = (value: unknown): number =>
	typeof value === "number" && Number.isSafeInteger(value) ? value : 0;

function refOf(raw: unknown): StoredRef[] {
	const row = (raw ?? {}) as Record<string, unknown>;
	const count = wholeNumber(row.count);
	const serial = wholeNumber(row.serial);
	const known = {
		...(count > 1 && { count }),
		...(typeof row.effect === "string" && row.effect && { effect: row.effect }),
		...(serial && { serial }),
	};
	if (typeof row.itemId === "string" && isObjectIdString(row.itemId)) {
		return [{ ...known, itemId: row.itemId }];
	}
	if (typeof row.name === "string" && typeof row.quality === "string") {
		return [{ ...known, name: row.name, quality: row.quality }];
	}
	if (serial) {
		return [known];
	}
	return typeof row.name === "string" && row.name ? [{ name: row.name }] : [];
}

const TRADES: ReadonlySet<unknown> = new Set(["trade_posted", "trade_sold"]);
/** What a trade names that is no item to look up. */
const NOT_ITEMS: ReadonlySet<unknown> = new Set([
	"Credits",
	"Gems",
	PRESENT_NAME,
]);

/** The rows a payload keeps of its items, and how many items there were. */
function rowsOf(p: Record<string, unknown>, kind: unknown): [unknown, unknown] {
	if (TRADES.has(kind) && Array.isArray(p.things)) {
		const things = p.things as (StoredRef | null)[];
		const items = things.filter(
			(row) => row?.itemId || row?.serial || !NOT_ITEMS.has(row?.name)
		);
		return [items, wholeNumber(p.total) - (things.length - items.length)];
	}
	// A rare find lists its items; a legacy lottery post counts them there.
	return Array.isArray(p.itemRefs)
		? [p.itemRefs, p.itemTotal]
		: [p.items, p.total];
}

const amount = (rows: readonly { count?: number }[]): number =>
	rows.reduce((sum, row) => sum + countOf(row), 0);

/** The items a stored payload names, or null when it names none. */
export function storedItems(
	payloadRaw: unknown,
	kind?: unknown
): StoredItems | null {
	const [rows, total] = rowsOf(
		(payloadRaw ?? {}) as Record<string, unknown>,
		kind
	);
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

type OwnMarks = Pick<PostItem, "head" | "serial" | "unusual" | "wear">;

const tile = (
	item: LinkedItem,
	href: string,
	count = 1,
	own: OwnMarks = {}
): PostItem => ({
	...(item.colouredName && { colouredName: item.colouredName }),
	...(count > 1 && { count }),
	fn: item.fn,
	href,
	id: item.id,
	image: item.image,
	name: item.name,
	quality: item.quality,
	type: item.type,
	...own,
});

/** The marks a copy has; the others are left out. */
const ownMarks = (serial: number, marks: CopyMarks | undefined): OwnMarks => ({
	...(marks?.head && { head: marks.head }),
	serial,
	...(marks?.unusual && { unusual: marks.unusual }),
	...(marks?.wear && { wear: marks.wear }),
});

/** The tile of one item, or null when it may not or cannot be shown. */
function tileOf(ref: StoredRef, lookup: PostItemLookup): PostItem | null {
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
	const unusual = unusualByName(ref.effect ?? "");
	const found: OwnMarks = unusual ? { unusual } : {};
	return copy && ref.serial && !copy.privateOwner
		? tile(item, copyHref, 1, {
				...found,
				...ownMarks(ref.serial, lookup.marks?.get(serial)),
			})
		: tile(item, catalogHref(item.id), ref.count, found);
}

/** Whether a copy looks different from the others of its item. */
const oneOfAKind = ({ head, id, serial, unusual, wear }: PostItem): boolean =>
	!id || Boolean(head || wear || (serial && unusual));

/** What tiles have in common to be one: the item and its Unusual effect. */
const groupKey = (one: PostItem, place: number): string =>
	oneOfAKind(one)
		? `${one.href} ${place}`
		: `${one.id} ${one.unusual?.id ?? ""}`;

/** Several copies of one item: the tile of the item, not of a copy. */
const together = ({ serial: _, ...item }: PostItem, count: number) => ({
	...item,
	count,
	href: catalogHref(item.id),
});

/** Copies of one item as one tile; those with different effects are apart. */
function groupTiles(tiles: readonly PostItem[]): PostItem[] {
	const groups = new Map<string, PostItem>();
	for (const next of tiles) {
		const key = groupKey(next, groups.size);
		const same = groups.get(key);
		groups.set(key, same ? together(same, amount([same, next])) : next);
	}
	return [...groups.values()];
}

/**
 * The tiles of one post, the best quality first and else in the order they
 * were stored; an item that cannot be shown counts as "more".
 */
export function postItemsOf(
	stored: StoredItems,
	lookup: PostItemLookup
): PostItems | null {
	const list = groupTiles(
		stored.itemRefs.flatMap((ref) => tileOf(ref, lookup) ?? [])
	).sort((a, b) => qualityRankOf(b.quality) - qualityRankOf(a.quality));
	return list.length > 0
		? { list, more: Math.max(0, stored.itemTotal - amount(list)) }
		: null;
}

/** Without a quality: any item of that name. */
const nameKey = (name: string, quality = "") => `${quality} ${name}`;

/**
 * The items of older finds, which stored a name and a quality, and of older
 * trades, which stored a name, by nameKey. A name that several items share
 * names none of them.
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
	const keyed = defs.flatMap(({ _id, name, quality }) =>
		[nameKey(name, quality ?? "Common"), nameKey(name)].map((key) => ({
			id: String(_id),
			key,
		}))
	);
	const byKey = Map.groupBy(keyed, ({ key }) => key);
	return new Map(
		[...byKey].flatMap(([key, [only, ...others]]) =>
			only && others.length === 0 ? [[key, only.id] as const] : []
		)
	);
}

/** The ref with its item found by name, when it stored only that. */
function namedRef(
	ref: StoredRef,
	byName: ReadonlyMap<string, string>
): StoredRef {
	const itemId = ref.name && byName.get(nameKey(ref.name, ref.quality));
	return itemId ? { ...ref, itemId } : ref;
}

/** The marks of the copies anybody may see, by serial. */
async function marksOf(
	copies: ReadonlyMap<string, CopyState>
): Promise<ReadonlyMap<string, CopyMarks>> {
	const serials = [...copies].flatMap(([serial, { privateOwner, wrapped }]) =>
		privateOwner || wrapped ? [] : [Number(serial)]
	);
	if (serials.length === 0) {
		return new Map();
	}
	const rows = await InventoryItemModel.find({ serial: { $in: serials } })
		.select("bountyHead serial unusual weapon")
		.lean<MarkRead[]>();
	const marks = await copyMarks(rows, null);
	return new Map(marks.map((mark, i) => [String(rows[i]?.serial), mark]));
}

interface StoredPost {
	_id: unknown;
	deleted?: number;
	kind?: unknown;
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
				? storedItems(post.payload, post.kind)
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
	const [definitions, marks] = await Promise.all([
		loadDefinitions(
			new Set(
				refs.flatMap(
					(ref) => ref.itemId ?? copies.get(String(ref.serial))?.itemId ?? []
				)
			)
		),
		marksOf(copies),
	]);
	for (const [id, items] of stored) {
		const shown = postItemsOf(items, { copies, definitions, marks });
		if (shown) {
			out.set(id, shown);
		}
	}
	return out;
}
