import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { FORUM_FEEDS, feedHref, type NavFeed } from "@/config/forum-pages";
import { apiGetPublicForPage } from "@/lib/api";
import { categoryAbout, categoryTitle } from "@/lib/og/category-model";
import { describe, pageMetadata } from "@/lib/seo";

import { ForumListPage, type ForumSearchParams } from "./forum-list-page";
import type { Category } from "./types";

/**
 * The category by its id or legacy number, from the same cached list the
 * page renders from (one shared read, not a second call per render). An
 * unknown one is a 404, as on the page.
 */
async function loadCategory(id: string): Promise<Category> {
	const { items } = await apiGetPublicForPage<{ items: Category[] }>(
		"/api/forum/categories"
	);
	const category = items.find((c) => c.id === id || String(c.legacyId) === id);
	if (!category) {
		notFound();
	}
	return category;
}

/** A tag's page, or one of its feeds. */
export async function categoryMetadata(
	id: string,
	feed: NavFeed
): Promise<Metadata> {
	const category = await loadCategory(id);
	const { label, listed } = FORUM_FEEDS[feed];
	const about = categoryAbout(category);
	const lead =
		feed === "overview"
			? `${category.name} on the titan.tf community forum.`
			: `${label} in ${category.name} on the titan.tf community forum.`;
	return pageMetadata({
		description: describe(about ? `${lead} ${about}` : lead),
		// opengraph-image.tsx next to each page draws the category's card.
		image: null,
		noindex: !listed,
		path: feedHref(feed, category.id),
		title: `${categoryTitle(category, feed)} · Forum`,
	});
}

export async function CategoryPage({
	feed,
	id,
	searchParams,
}: {
	feed: NavFeed;
	id: string;
	searchParams?: ForumSearchParams;
}) {
	const category = await loadCategory(id);
	return (
		<>
			<JsonLd
				data={breadcrumbList([
					{ name: "Forum", path: "/forum" },
					{ name: category.name, path: feedHref("overview", category.id) },
				])}
			/>
			<ForumListPage categoryId={id} feed={feed} searchParams={searchParams} />
		</>
	);
}
