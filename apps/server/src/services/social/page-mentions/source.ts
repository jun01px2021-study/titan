// What one kind of page brings to the registry of page mentions (./index.ts):
// its cards for a reader, and its search. 18+ kinds are closed to who has not
// said they are an adult before a source is asked at all.
import type {
	PageHit,
	PageItem,
	ShownPage,
} from "@hype/contracts/page-mentions";

import type { LinkedItem } from "../../core/item-links";
import type { SearchResult } from "../../core/search";

/** Who reads the cards or searches. */
export interface PageViewer {
	adult: boolean;
	/** Null when signed out. */
	userId: string | null;
}

/** A card without what its address already says. */
export type PageBody = Omit<ShownPage, "href" | "kind" | "ref" | "state">;

/** A search result without its kind. */
export type PageFind = Omit<PageHit, "kind">;

export interface PageSource {
	/**
	 * The cards by ref. A page this reader may not see, or that is not there,
	 * is left out: both read "Not available", so nothing tells them apart.
	 */
	cards: (
		refs: readonly string[],
		viewer: PageViewer
	) => Promise<Map<string, PageBody>>;
	/** Pages by name; nothing typed gives the first ones. */
	search: (q: string, viewer: PageViewer, limit: number) => Promise<PageFind[]>;
}

const NUMBER_RE = /^\d{1,9}$/u;

/** Refs as a query: numbers of the old site under `field`, the rest as ids. */
export function byRefs(
	refs: readonly string[],
	field: string
): Record<string, unknown> {
	const ids = refs.filter((ref) => !NUMBER_RE.test(ref));
	const numbers = refs.filter((ref) => NUMBER_RE.test(ref)).map(Number);
	return { $or: [{ _id: { $in: ids } }, { [field]: { $in: numbers } }] };
}

export const pageItem = (item: LinkedItem): PageItem => ({
	fn: item.fn,
	id: item.id,
	image: item.image,
	name: item.name,
	quality: item.quality,
	type: item.type,
});

/** A row of the site search as a find. */
export const toFind = (row: SearchResult): PageFind => ({
	description: row.description ?? "",
	image: row.image ?? null,
	item: row.item ?? null,
	ref: row.id,
	title: row.title,
});

export const count = (n: number): string => n.toLocaleString("en-US");
