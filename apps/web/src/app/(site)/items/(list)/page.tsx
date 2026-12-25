import type { Metadata } from "next";

import { CatalogBrowser } from "@/components/item-catalog/catalog-browser";
import { loadCatalogPage } from "@/components/item-catalog/load-catalog";
import {
	catalogQuery,
	parseCatalogState,
} from "@/components/item-catalog/url-state";
import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { RememberedList } from "@/components/site/remembered-list";
import { pageMetadata } from "@/lib/seo";

type SearchParams = Record<string, string | string[] | undefined>;

const SEO = {
	description:
		"Every titan.tf item in one place: hats, trails, name tags, chests, trading cards and more. Search and filter by type, rarity, source and event, and see prices.",
	path: "/items",
	title: "Item Catalog",
};

/**
 * The plain list is the page search engines keep; a filtered or later page
 * stays out of the index (its canonical is still /items).
 */
export async function generateMetadata({
	searchParams,
}: {
	searchParams: Promise<SearchParams>;
}): Promise<Metadata> {
	const state = parseCatalogState(await searchParams);
	return pageMetadata({ ...SEO, noindex: catalogQuery(state) !== "" });
}

/**
 * Streams in behind loading.tsx, which has the same header and the skeleton.
 * A second skeleton here would send and measure the sample grid twice.
 */
export default async function ItemCatalogPage({
	searchParams,
}: {
	searchParams: Promise<SearchParams>;
}) {
	const state = parseCatalogState(await searchParams);
	const data = await loadCatalogPage(state);
	return (
		<PageContainer className="max-w-7xl">
			<JsonLd
				data={breadcrumbList([{ name: "Item Catalog", path: "/items" }])}
			/>
			<PageHeader
				description="Every item on titan.tf, whether you own it or not: what it is, how to get it and what it is worth."
				title="Item Catalog"
			/>
			<RememberedList
				choices="type quality source season tradable sort"
				name="items"
			>
				<CatalogBrowser data={data} state={state} />
			</RememberedList>
		</PageContainer>
	);
}
