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
import { bestGroupsFirst } from "@hype/contracts/search-rank";

import { GLOBAL_SEARCH_MIN } from "../../core/search";
// Registers the sections some kinds search in.
import "../../core/search-providers";
import { coinflipPages, jackpotPages, legendsPages } from "./arcade";
import { eventPages, guildPages, workshopPages } from "./community";
import { contractPages } from "./contracts";
import { giveawayPages } from "./giveaways";
import { marketPages } from "./market";
import { mapPages, serverPages } from "./play";
import { shopPages } from "./shop";
import type { PageBody, PageFind, PageSource, PageViewer } from "./source";
import { postPages, threadPages } from "./talk";
import { loadoutPages, outpostPages, tradePages } from "./trades";

export type { PageViewer } from "./source";

const SOURCES: Readonly<Record<PageKind, PageSource>> = {
	coinflip: coinflipPages,
	contract: contractPages,
	event: eventPages,
	giveaway: giveawayPages,
	guild: guildPages,
	jackpot: jackpotPages,
	legends: legendsPages,
	listing: marketPages,
	loadout: loadoutPages,
	map: mapPages,
	outpost: outpostPages,
	post: postPages,
	server: serverPages,
	shop: shopPages,
	thread: threadPages,
	trade: tradePages,
	workshop: workshopPages,
};

/** Results per kind while every kind is searched, and in a list of one kind. */
const FEW = 3;
const MANY = 12;
/** Kinds in a list of every kind, the best match first. */
const GROUPS_MAX = 6;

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

interface Found {
	items: PageFind[];
	kind: PageKind;
}

/** The few best of every kind. A kind that fails or is slow is left out. */
async function searchAll(q: string, viewer: PageViewer): Promise<Found[]> {
	const kinds = PAGE_KIND_LIST.filter((kind) => !isClosed(kind, viewer));
	const settled = await Promise.allSettled(
		kinds.map(async (kind) => ({
			items: await SOURCES[kind].search(q, viewer, FEW),
			kind,
		}))
	);
	const found = settled.flatMap((result) =>
		result.status === "fulfilled" && result.value.items.length > 0
			? [result.value]
			: []
	);
	return bestGroupsFirst(found).slice(0, GROUPS_MAX);
}

async function searchOne(
	kind: PageKind,
	q: string,
	viewer: PageViewer
): Promise<Found[]> {
	if (isClosed(kind, viewer)) {
		return [];
	}
	const items = await SOURCES[kind].search(q, viewer, MANY);
	return items.length > 0 ? [{ items, kind }] : [];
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
	const groups = only
		? await searchOne(only, typed, viewer)
		: await searchAll(typed, viewer);
	return groups.map(({ items, kind }) => ({
		items: items.map(({ description, image, item, ref, title }) => ({
			description,
			image,
			item,
			kind,
			ref,
			title,
		})),
		kind,
		title: PAGE_KINDS[kind].many,
	}));
}
