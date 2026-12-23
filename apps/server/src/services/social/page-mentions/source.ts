// What one kind of page brings to the registry of page mentions (./index.ts):
// its cards for a reader, and its search. 18+ kinds are closed to who has not
// said they are an adult before a source is asked at all.
import {
	type PageHit,
	type PageItem,
	type PageKind,
	pageTargetOf,
	type ShownPage,
} from "@hype/contracts/page-mentions";

import type { LinkedItem } from "../../core/item-links";
import { type SearchResult, searchSection } from "../../core/search";

/** Who reads the cards or searches. */
export interface PageViewer {
	adult: boolean;
	/** Null when signed out. */
	userId: string | null;
}

/** A card without what its address already says. */
export type PageBody = Omit<ShownPage, "href" | "kind" | "ref" | "state">;

/** A search result without its kind; `score` puts the kinds in order. */
export type PageFind = Omit<PageHit, "kind"> & { score?: number | undefined };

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

/** A card with only what its page has. */
export const cardOf = (
	body: Partial<PageBody> & Pick<PageBody, "title">
): PageBody => ({
	action: "View",
	facts: [],
	image: null,
	item: null,
	progress: null,
	time: null,
	...body,
});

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
	score: row.score,
	title: row.title,
});

/**
 * Finds a kind in a section of the site search. A section can hold other
 * pages too (the Workshop has collections): the address says which is which.
 */
export const searchIn =
	(kind: PageKind, section: string): PageSource["search"] =>
	async (q, viewer, limit) => {
		const rows = await searchSection(section, q, limit * 2, viewer.userId);
		return rows
			.flatMap((row): PageFind[] => {
				const page = pageTargetOf(row.href);
				return page?.kind === kind ? [{ ...toFind(row), ref: page.ref }] : [];
			})
			.slice(0, limit);
	};

export const count = (n: number): string => n.toLocaleString("en-US");
