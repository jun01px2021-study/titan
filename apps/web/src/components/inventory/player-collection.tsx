import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";

import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { PageContainer } from "@/components/site/page-header";
import { type CollectionView, collectionHref } from "@/config/collection-views";
import { ApiError, apiGet, isMalformedRef } from "@/lib/api";
import { describe, pageMetadata } from "@/lib/seo";
import { count, plural } from "@/lib/seo-schema-social";

import { CollectionBook } from "./collection-book";
import type { CollectionResponse } from "./types";

/**
 * The collection for metadata, the crumbs and the 404 (one request per
 * render; the book itself reads in the browser). `missing`: no such player;
 * `private`: a private inventory's checklist; `unavailable`: any other failure.
 */
type CollectionRead =
	| { data: CollectionResponse }
	| { status: "missing" | "unavailable" }
	| { message: string; status: "private" };

const read = cache(
	async (user: string, view: CollectionView): Promise<CollectionRead> => {
		try {
			const data = await apiGet<CollectionResponse>(
				`/api/inventory/collection/${encodeURIComponent(user)}`,
				{ view }
			);
			return { data };
		} catch (error) {
			if (error instanceof ApiError) {
				if (error.status === 404 || isMalformedRef(error)) {
					return { status: "missing" };
				}
				if (error.status === 401 || error.status === 403) {
					return { message: error.message, status: "private" };
				}
			}
			return { status: "unavailable" };
		}
	}
);

/** "Heavy's collection book on titan.tf: 214 of 1,050 items (20%) across 12 sets." */
function collectionDescription(data: CollectionResponse): string {
	const sets = data.sections.filter((section) => section.total > 0).length;
	const what =
		data.view === "book" ? "collection book" : "collection checklist";
	const percent = Math.floor(data.percent);
	return describe(
		`${data.owner.name}'s ${what} on titan.tf: ${count(data.count)} of ${plural(data.total, "item")} (${percent}%) across ${plural(sets, "set")}.`
	);
}

const TITLES: Record<CollectionView, string> = {
	book: "Collection",
	checklist: "Collection Checklist",
};

/** Title, description and address of one view of a player's collection. */
export async function playerCollectionMetadata(
	user: string,
	view: CollectionView
): Promise<Metadata> {
	const result = await read(user, view);
	if ("data" in result) {
		const { data } = result;
		return pageMetadata({
			description: collectionDescription(data),
			// "me" is whoever looks; an empty book has nothing to find, and the
			// checklist only repeats the backpack.
			noindex: user === "me" || data.count === 0 || view === "checklist",
			path: collectionHref(view, data.owner.steamId),
			title: `${data.owner.name} · ${TITLES[view]}`,
		});
	}
	if (result.status === "missing") {
		notFound();
	}
	return pageMetadata({
		description:
			result.status === "private"
				? result.message
				: `A player's collection ${view} of titan.tf items.`,
		noindex: true,
		path: collectionHref(view, user),
		title: TITLES[view],
	});
}

/** A player's collection book or checklist, for the page of each. */
export async function PlayerCollection({
	user,
	view,
}: {
	user: string;
	view: CollectionView;
}) {
	const result = await read(user, view);
	if ("status" in result && result.status === "missing") {
		notFound();
	}
	const owner = "data" in result ? result.data.owner : null;
	const id = owner?.steamId ?? user;
	const crumbs = [
		...(owner ? [{ name: owner.name, path: `/u/${owner.steamId}` }] : []),
		{ name: "Collection", path: collectionHref("book", id) },
		...(view === "checklist"
			? [{ name: "Checklist", path: collectionHref(view, id) }]
			: []),
	];
	return (
		<PageContainer>
			<JsonLd data={breadcrumbList(crumbs)} />
			<CollectionBook user={user} view={view} />
		</PageContainer>
	);
}
