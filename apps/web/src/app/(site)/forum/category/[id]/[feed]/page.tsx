// One feed of a tag: /forum/category/<id>/trending.
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import {
	CategoryPage,
	categoryMetadata,
} from "@/components/forum/category-page";
import type { ForumSearchParams } from "@/components/forum/forum-list-page";
import { feedOfSlug, type NavFeed } from "@/config/forum-pages";

interface Props {
	params: Promise<{ feed: string; id: string }>;
	searchParams: ForumSearchParams;
}

const feedOrNotFound = (slug: string): NavFeed =>
	feedOfSlug(slug) ?? notFound();

export async function generateMetadata({ params }: Props): Promise<Metadata> {
	const { feed, id } = await params;
	return categoryMetadata(id, feedOrNotFound(feed));
}

export default async function ForumCategoryFeedPage({
	params,
	searchParams,
}: Props) {
	const { feed, id } = await params;
	return (
		<CategoryPage
			feed={feedOrNotFound(feed)}
			id={id}
			searchParams={searchParams}
		/>
	);
}
