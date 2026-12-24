import {
	BLOG_DRAFT_NEW_HREF,
	BLOG_DRAFTS_HREF,
	BLOG_DRAFTS_PATH,
} from "@hype/contracts/blog-drafts";
import type { BlogDraftList } from "@hype/contracts/blog-drafts-schemas";
import { Button } from "@hype/ui/components/button";
import {
	Empty,
	EmptyDescription,
	EmptyHeader,
	EmptyTitle,
} from "@hype/ui/components/empty";
import { PlusIcon } from "lucide-react";
import type { Metadata, Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { DraftList } from "@/components/blog-drafts/draft-list";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { apiGetForPage } from "@/lib/api";
import { NOINDEX } from "@/lib/seo";

export const metadata: Metadata = { ...NOINDEX, title: "My blog posts" };

/**
 * A community writer's own posts (#232). A 404 for everyone who is not a
 * writer and never wrote one.
 */
export default async function BlogDraftsPage() {
	const { items, writer } = await apiGetForPage<BlogDraftList>(
		BLOG_DRAFTS_PATH,
		undefined,
		{ callbackURL: BLOG_DRAFTS_HREF }
	);
	if (!writer && items.length === 0) {
		notFound();
	}
	return (
		<PageContainer>
			<PageHeader
				actions={
					writer ? (
						<Button
							className="pointer-coarse:h-11 max-sm:h-11"
							nativeButton={false}
							render={<Link href={BLOG_DRAFT_NEW_HREF as Route} />}
						>
							<PlusIcon aria-hidden /> New post
						</Button>
					) : null
				}
				description={
					writer
						? "Write a post and send it to staff. They read it and put it on the blog under your name."
						: "You are not a writer any more. You can still read your posts."
				}
				title="My blog posts"
			/>
			{items.length > 0 ? (
				<DraftList drafts={items} />
			) : (
				<Empty className="bg-card py-12">
					<EmptyHeader>
						<EmptyTitle>No posts yet</EmptyTitle>
						<EmptyDescription>
							Your drafts and the posts you sent to staff show up here.
						</EmptyDescription>
					</EmptyHeader>
				</Empty>
			)}
		</PageContainer>
	);
}
