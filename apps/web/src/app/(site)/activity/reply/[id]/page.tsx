import { plainPlayerName } from "@hype/contracts/colour-codes";
import { htmlToPlainText } from "@hype/contracts/html-text";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ComposerRoot } from "@/components/composer/composer-root";
import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { BackLink } from "@/components/site/back-link";
import { PageContainer } from "@/components/site/page-header";
import { threadHref } from "@/components/social/post-href";
import { ReplyDetail } from "@/components/social/reply-detail";
import { loadReply } from "@/lib/reply-page";
import { describe, pageMetadata } from "@/lib/seo";
import { postTitle } from "@/lib/seo-schema-social";

interface Props {
	params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
	const data = await loadReply((await params).id);
	if (!data) {
		return { title: "Reply not found" };
	}
	const { comment, post } = data;
	const title = `${plainPlayerName(comment.author.name)}'s Reply`;
	// Folded after reports (#201): nothing of its text outside the page.
	const text = comment.fold ? "" : describe(htmlToPlainText(comment.html));
	return pageMetadata({
		description: text || `${title} to "${postTitle(post)}" on titan.tf.`,
		// opengraph-image.tsx next to this page draws the reply's card.
		image: null,
		noindex:
			post.deleted !== 0 || Boolean(post.guild?.only) || Boolean(comment.fold),
		path: `/activity/reply/${comment.id}`,
		title,
		type: "article",
	});
}

/** A comment or reply on its own page, with its own link to share (#1416). */
export default async function ReplyPage({ params }: Props) {
	const data = await loadReply((await params).id);
	if (!data) {
		notFound();
	}
	const { comment, post } = data;
	const name = plainPlayerName(comment.author.name);
	return (
		<PageContainer className="max-w-3xl [--post-bleed:1rem]">
			<JsonLd
				data={[
					breadcrumbList([
						{ name: "Activity", path: "/activity" },
						{ name: postTitle(post), path: threadHref(post) },
						{
							name: `Reply by ${name}`,
							path: `/activity/reply/${comment.id}`,
						},
					]),
				]}
			/>
			<h1 className="sr-only">Reply by {name}</h1>
			<ComposerRoot
				// Patch notes are an archive: their comments are closed.
				replyable={post.deleted === 0 && post.kind !== "patch"}
				replyTo={comment.author.name}
			>
				<BackLink href={threadHref(post)}>
					{post.page?.title ?? "Post"}
				</BackLink>
				{/* Its own state per comment: a reply opens another one here. */}
				<ReplyDetail data={data} key={comment.id} />
			</ComposerRoot>
		</PageContainer>
	);
}
