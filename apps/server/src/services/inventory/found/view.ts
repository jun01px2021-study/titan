// Display data of found entries (`FoundItem`, `@hype/contracts/found`):
// item definitions from the in-memory catalog (catalog-cache.ts, no `$lookup`
// per row) with the copy's own fields, flair from the flair catalogue.
import { findFlairItem } from "@hype/contracts/flair-catalog";
import type {
	FoundItem,
	FoundMethod,
	FoundRefKind,
} from "@hype/contracts/found";
import type { ItemCopyView } from "@hype/contracts/item-copy";
import { readSource, type StoredItemSource } from "@hype/contracts/item-source";
import { mongoose } from "@hype/db";

import { toItemDefView } from "../catalog";
import { storeCatalog } from "../catalog-cache";
import { heldCopies, inventoryCopies, withCopy } from "../item-copies";
import { hidesItem } from "../present-view";
import type { ClientSession, Id, StoredFoundRef } from "./types";

/** What the window shows of one item: a present stays a present. */
export interface FoundDisplay extends ItemCopyView {
	color: string | null;
	image: string | null;
	name: string;
	quality: string | null;
}

const UNKNOWN: FoundDisplay = {
	color: null,
	image: null,
	name: "Unknown item",
	quality: null,
};

/** The copy each ref points at, in order; undefined for flair or a gone one. */
async function refCopies(
	refs: readonly StoredFoundRef[],
	viewerId: Id,
	session?: ClientSession
): Promise<(ItemCopyView | undefined)[]> {
	const idsOf = (kind: FoundRefKind) =>
		refs
			.filter((ref) => ref.kind === kind && mongoose.isValidObjectId(ref.id))
			.map((ref) => ref.id);
	const owned = await inventoryCopies(idsOf("item"), viewerId, session);
	const held = await heldCopies(idsOf("bank"), viewerId, session);
	return refs.map((ref) => (ref.kind === "bank" ? held : owned).get(ref.id));
}

/**
 * Display data per ref, in order, as the player who got them sees it. A deleted
 * definition shows as "Unknown item".
 */
export async function displayRefs(
	refs: readonly StoredFoundRef[],
	viewerId: Id,
	session?: ClientSession
): Promise<FoundDisplay[]> {
	const ids = refs.flatMap((r) => (r.itemId ? [String(r.itemId)] : []));
	const catalog = ids.length > 0 ? await storeCatalog(ids) : null;
	const copies = await refCopies(refs, viewerId, session);
	return refs.map((ref, i) => {
		if (ref.kind === "flair") {
			const flair = findFlairItem(ref.id);
			return flair
				? { color: null, image: null, name: flair.name, quality: flair.quality }
				: UNKNOWN;
		}
		const def = ref.itemId ? catalog?.get(String(ref.itemId)) : undefined;
		if (!def) {
			return UNKNOWN;
		}
		const view = toItemDefView(def);
		const { function: color, ...shown } = withCopy(
			{
				function: view.function,
				image: view.image,
				name: view.name,
				quality: view.quality,
			},
			copies[i]
		);
		return { ...shown, color: color || null };
	});
}

/** One entry on the wire. */
export interface FoundRow {
	earned?: StoredItemSource | null;
	from?: { name?: string | null } | null;
	id: string;
	method: FoundMethod;
	ref: StoredFoundRef;
}

export async function toFoundItems(
	rows: readonly FoundRow[],
	viewerId: Id,
	session?: ClientSession
): Promise<FoundItem[]> {
	const shown = await displayRefs(
		rows.map((r) => r.ref),
		viewerId,
		session
	);
	return rows.map((row, i) => {
		const display = shown[i] ?? UNKNOWN;
		const hidden = hidesItem(display.wrap);
		const known = display !== UNKNOWN && row.ref.itemId && !hidden;
		return {
			...display,
			catalogId: known ? String(row.ref.itemId) : null,
			// What was done for it would say what is inside a present.
			earned: hidden || row.method === "gift" ? null : readSource(row.earned),
			from: row.from?.name || null,
			id: row.id,
			itemId: row.ref.id,
			method: row.method,
		};
	});
}
