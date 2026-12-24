import { plainText } from "@hype/contracts/colour-codes";
import { catalogSlugRef } from "@hype/contracts/item-catalog";
import { itemTypeName } from "@hype/contracts/item-type-names";
import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";

import { CatalogItemView } from "@/components/item-catalog/item-detail";
import { loadCatalogDetail } from "@/components/item-catalog/load-catalog";
import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { PageContainer } from "@/components/site/page-header";
import { itemImageUrl } from "@/lib/items";
import { describe, pageMetadata } from "@/lib/seo";
import { productNode } from "@/lib/seo-schema";
import { article } from "@/lib/seo-schema-workshop";

interface Props {
	params: Promise<{ slug: string }>;
}

/** The item a slug names (by the id or legacy number it starts with), or a 404. */
async function detailOf(params: Props["params"]) {
	const { slug } = await params;
	const ref = catalogSlugRef(slug);
	const detail = ref ? await loadCatalogDetail(ref) : null;
	if (!detail) {
		notFound();
	}
	return { detail, slug };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
	const { detail } = await detailOf(params);
	const { item, circulation } = detail;
	const name = `${item.quality} ${plainText(item.name)}`;
	const facts = [
		`${name}, ${article(itemTypeName(item.type) || "item")} on titan.tf.`,
		detail.ways.length > 0
			? `Get it from: ${detail.ways
					.slice(0, 3)
					.map((w) => w.label)
					.join(", ")}.`
			: null,
		`${circulation.copies.toLocaleString("en-US")} in circulation.`,
		plainText(item.description),
	];
	return pageMetadata({
		description: describe(facts.filter(Boolean).join(" ")),
		image: item.image
			? { alt: name, url: itemImageUrl(item.image) }
			: undefined,
		path: `/items/${item.slug}`,
		title: `${plainText(item.name)} · Item Catalog`,
	});
}

/** One item definition's catalog page: `/items/3201-the-scout`. */
export default async function CatalogItemPage({ params }: Props) {
	const { detail, slug } = await detailOf(params);
	const { item } = detail;
	if (slug !== item.slug) {
		// `/items/3201`, an old name or the definition id: one address per item.
		permanentRedirect(`/items/${item.slug}`);
	}
	const path = `/items/${item.slug}`;
	const name = `${item.quality} ${plainText(item.name)}`;
	return (
		<PageContainer>
			<JsonLd
				data={[
					// Priced in site credits or gems only: no Offer (not a real currency).
					productNode({
						category: item.type,
						description: plainText(item.description) || null,
						image: item.image,
						name,
						path,
						sku: item.legacyId === null ? item.id : String(item.legacyId),
					}),
					breadcrumbList([
						{ name: "Item Catalog", path: "/items" },
						{ name, path },
					]),
				]}
			/>
			<CatalogItemView detail={detail} />
		</PageContainer>
	);
}
