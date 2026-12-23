/**
 * The registry of the pages a text can mention (#1757): one source per kind,
 * beside its entry in `PAGE_KINDS` (@hype/contracts/page-mentions). The rules
 * every kind shares are here: 18+ kinds are closed to who has not said they
 * are an adult, and what a source leaves out is "gone" without a reason.
 */
import type { PageSearchResponse } from "@hype/contracts/page-mention-schemas";
import {
	PAGE_KIND_LIST,
	PAGE_KINDS,
	type PageCard,
	type PageKind,
	type PageTarget,
	pageTargetHref,
} from "@hype/contracts/page-mentions";

import { GLOBAL_SEARCH_MIN } from "../../core/search";
// Registers the sections some kinds search in.
import "../../core/search-providers";
import { contractPages } from "./contracts";
import { giveawayPages } from "./giveaways";
import { marketPages } from "./market";
import { shopPages } from "./shop";
import type { PageBody, PageSource, PageViewer } from "./source";

export type { PageViewer } from "./source";

const SOURCES: Readonly<Record<PageKind, PageSource>> = {
	contract: contractPages,
	giveaway: giveawayPages,
	listing: marketPages,
	shop: shopPages,
};

/** Results per kind while every kind is searched, and in a list of one kind. */
const FEW = 3;
const MANY = 12;

const isClosed = (kind: PageKind, viewer: PageViewer): boolean =>
	Boolean(PAGE_KINDS[kind].adult) && !viewer.adult;

/** The card of each page for this reader, in the order asked. */
export async function pageCards(
	pages: readonly PageTarget[],
	viewer: PageViewer
): Promise<PageCard[]> {
	const found = new Map<PageKind, Map<string, PageBody>>();
	await Promise.all(
		PAGE_KIND_LIST.map(async (kind) => {
			const refs = pages.filter((p) => p.kind === kind).map((p) => p.ref);
			if (refs.length > 0 && !isClosed(kind, viewer)) {
				found.set(kind, await SOURCES[kind].cards(refs, viewer));
			}
		})
	);
	return pages.map(({ kind, ref }): PageCard => {
		if (isClosed(kind, viewer)) {
			return { kind, ref, state: "closed" };
		}
		const body = found.get(kind)?.get(ref);
		return body
			? {
					...body,
					href: pageTargetHref({ kind, ref }),
					kind,
					ref,
					state: "shown",
				}
			: { kind, ref, state: "gone" };
	});
}

/**
 * Pages by name, grouped by kind. With one kind and nothing typed: its first
 * ones, for a picker somebody just opened.
 */
export async function searchPages(
	q: string,
	only: PageKind | null,
	viewer: PageViewer
): Promise<PageSearchResponse["groups"]> {
	const typed = q.trim();
	if (typed.length < GLOBAL_SEARCH_MIN && !(only && typed === "")) {
		return [];
	}
	const kinds = (only ? [only] : PAGE_KIND_LIST).filter(
		(kind) => !isClosed(kind, viewer)
	);
	const groups = await Promise.all(
		kinds.map(async (kind) => ({
			items: (await SOURCES[kind].search(typed, viewer, only ? MANY : FEW)).map(
				(page) => ({ ...page, kind })
			),
			kind,
			title: PAGE_KINDS[kind].many,
		}))
	);
	return groups.filter((group) => group.items.length > 0);
}
