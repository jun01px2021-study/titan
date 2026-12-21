import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";

import { CollectionBook } from "@/components/inventory/collection-book";
import type { CollectionResponse } from "@/components/inventory/types";
import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { PageContainer } from "@/components/site/page-header";
import { ApiError, apiGet, isMalformedRef } from "@/lib/api";
import { describe, pageMetadata } from "@/lib/seo";
import { count, plural } from "@/lib/seo-schema-social";

type View = "book" | "checklist";

interface Props {
	params: Promise<{ user: string }>;
	searchParams: Promise<{ view?: string }>;
}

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
	async (user: string, view: View): Promise<CollectionRead> => {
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

async function args({ params, searchParams }: Props) {
	const [{ user }, { view }] = await Promise.all([params, searchParams]);
	return {
		user: decodeURIComponent(user),
		view: (view === "checklist" ? "checklist" : "book") as View,
	};
}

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

export async function generateMetadata(props: Props): Promise<Metadata> {
	const { user, view } = await args(props);
	const result = await read(user, view);
	if ("data" in result) {
		const { data } = result;
		return pageMetadata({
			description: collectionDescription(data),
			// "me" is whoever looks; an empty book has nothing to find.
			noindex: user === "me" || data.count === 0,
			// The checklist is another view of the same collection.
			path: `/collection/${data.owner.steamId}`,
			title: `${data.owner.name} · Collection`,
		});
	}
	if (result.status === "missing") {
		notFound();
	}
	return pageMetadata({
		description:
			result.status === "private"
				? result.message
				: "A player's collection book of titan.tf items.",
		noindex: true,
		path: `/collection/${encodeURIComponent(user)}`,
		title: "Collection",
	});
}

/** collection/{id}: a player's collection book (or ?view=checklist). */
export default async function UserCollectionPage(props: Props) {
	const { user, view } = await args(props);
	const result = await read(user, view);
	if ("status" in result && result.status === "missing") {
		notFound();
	}
	const owner = "data" in result ? result.data.owner : null;
	const crumbs = owner
		? [
				{ name: owner.name, path: `/u/${owner.steamId}` },
				{ name: "Collection", path: `/collection/${owner.steamId}` },
			]
		: [{ name: "Collection", path: `/collection/${encodeURIComponent(user)}` }];
	return (
		<PageContainer>
			<JsonLd data={breadcrumbList(crumbs)} />
			<CollectionBook user={user} view={view} />
		</PageContainer>
	);
}
