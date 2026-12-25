import type { Metadata } from "next";
import { cache } from "react";

import { INVENTORY_FIRST_PAGE } from "@/components/inventory/constants";
import { InventoryBrowser } from "@/components/inventory/inventory-browser";
import type { InventoryPage } from "@/components/inventory/types";
import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { apiGet } from "@/lib/api";
import {
	inventoryDescription,
	ownerIsOpen,
	ownerName,
} from "@/lib/og/inventory-model";
import { pageMetadata } from "@/lib/seo";

interface Props {
	params: Promise<{ user: string }>;
}

/**
 * First page on the server, once for metadata and page: the grid is in the
 * first HTML instead of waiting for hydration + a browser fetch. Errors
 * (private, unknown user) fall through to the client, which renders its own
 * unavailable state.
 */
const readFirstPage = cache((user: string) =>
	apiGet<InventoryPage>(
		`/api/inventory/users/${encodeURIComponent(user)}/items`,
		{ ...INVENTORY_FIRST_PAGE, mode: "inspect" }
	).catch(() => undefined)
);

const pathOf = (user: string) => `/inventory/${encodeURIComponent(user)}`;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
	const user = decodeURIComponent((await params).user);
	const page = await readFirstPage(user);
	// A private or banned player's items stay out of search and previews.
	if (!(page && (await ownerIsOpen(page.owner)))) {
		return pageMetadata({
			description: "A player's items on titan.tf.",
			image: null,
			noindex: true,
			path: pathOf(user),
			title: "Inventory",
		});
	}
	return pageMetadata({
		description: inventoryDescription(page),
		// The share picture is the segment's opengraph-image.tsx.
		image: null,
		// "me" is whoever looks; an empty inventory has nothing to find.
		noindex: user === "me" || page.summary.total === 0,
		path: pathOf(page.owner.steamId),
		title: `${ownerName(page.owner)} · Inventory`,
	});
}

/** inventory/{id}: someone's inventory by SteamID (any format) or legacy user id. */
export default async function UserInventoryPage({ params }: Props) {
	const user = decodeURIComponent((await params).user);
	const initialPage = await readFirstPage(user);
	const owner = initialPage?.owner;
	return (
		<>
			{owner ? (
				<JsonLd
					data={breadcrumbList([
						{ name: ownerName(owner), path: `/u/${owner.steamId}` },
						{ name: "Inventory", path: pathOf(owner.steamId) },
					])}
				/>
			) : null}
			<InventoryBrowser initialPage={initialPage} user={user} />
		</>
	);
}
