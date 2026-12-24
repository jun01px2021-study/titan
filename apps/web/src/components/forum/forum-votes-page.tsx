import type { ReactNode } from "react";

import { PageContainer, PageHeader } from "@/components/site/page-header";
import { NewVoteLink, VotesTabs } from "@/components/workshop/votes-tabs";
import { apiGetPublicForPage } from "@/lib/api";

import { ForumFeedSubNav } from "./forum-mobile-nav";
import { ForumNav } from "./forum-nav";
import type { Category } from "./types";

/**
 * The Votes tab of the forum (#1923): the board and your own votes, with the
 * forum's menu beside them like its feeds. The tag select and New Thread of
 * a phone's feeds stay out: a vote has no tags and is no thread.
 */
export async function ForumVotesPage({
	children,
	description,
	title,
}: {
	children: ReactNode;
	description: string;
	title: string;
}) {
	const { items: categories } = await apiGetPublicForPage<{
		items: Category[];
	}>("/api/forum/categories");
	return (
		<PageContainer>
			<ForumFeedSubNav activeCategory={null} activeFeed="votes" />
			<PageHeader
				actions={<NewVoteLink />}
				description={description}
				title={title}
			/>
			<div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[200px_minmax(0,1fr)]">
				<aside className="hidden lg:sticky lg:top-16 lg:block lg:self-start">
					<ForumNav
						activeCategory={null}
						activeFeed="votes"
						categories={categories}
					/>
				</aside>
				<section className="min-w-0">
					<VotesTabs />
					{children}
				</section>
			</div>
		</PageContainer>
	);
}
