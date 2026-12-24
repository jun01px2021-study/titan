import {
	BLOG_DRAFT_NEW_HREF,
	BLOG_DRAFTS_PATH,
} from "@hype/contracts/blog-drafts";
import type { BlogDraftList } from "@hype/contracts/blog-drafts-schemas";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { DraftEditor } from "@/components/blog-drafts/draft-editor";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { apiGetForPage } from "@/lib/api";
import { NOINDEX } from "@/lib/seo";

export const metadata: Metadata = { ...NOINDEX, title: "Write a blog post" };

export default async function NewBlogDraftPage() {
	const { writer } = await apiGetForPage<BlogDraftList>(
		BLOG_DRAFTS_PATH,
		undefined,
		{ callbackURL: BLOG_DRAFT_NEW_HREF }
	);
	if (!writer) {
		notFound();
	}
	return (
		<PageContainer>
			<PageHeader title="Write a blog post" />
			<DraftEditor />
		</PageContainer>
	);
}
