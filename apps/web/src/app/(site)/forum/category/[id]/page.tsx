// Legacy forum.php?category=<id> (forum/category/<id>): feeds filtered by tag.
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import {
	ForumListPage,
	type ForumSearchParams,
} from "@/components/forum/forum-list-page";
import type { Category } from "@/components/forum/types";
import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { apiGetPublicForPage } from "@/lib/api";
import { describe, pageMetadata } from "@/lib/seo";

interface Props {
	params: Promise<{ id: string }>;
	searchParams: ForumSearchParams;
}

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

/** Feeds that depend on the viewer or a query: not pages of their own. */
const PRIVATE_FEEDS = new Set(["search", "subscribed"]);

export async function generateMetadata({
	params,
	searchParams,
}: Props): Promise<Metadata> {
	const [{ id }, query] = await Promise.all([params, searchParams]);
	const category = await loadCategory(id);
	return pageMetadata({
		description: describe(
			category.description ||
				`Threads tagged ${category.name} on the titan.tf community forum.`
		),
		noindex: typeof query.feed === "string" && PRIVATE_FEEDS.has(query.feed),
		path: `/forum/category/${category.id}`,
		title: `${category.name} · Forum`,
	});
}

export default async function ForumCategoryPage({
	params,
	searchParams,
}: Props) {
	const { id } = await params;
	const category = await loadCategory(id);
	return (
		<>
			<JsonLd
				data={breadcrumbList([
					{ name: "Forum", path: "/forum" },
					{ name: category.name, path: `/forum/category/${category.id}` },
				])}
			/>
			<ForumListPage categoryId={id} searchParams={searchParams} />
		</>
	);
}
