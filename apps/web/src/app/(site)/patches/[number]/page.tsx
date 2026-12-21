import { Alert, AlertDescription } from "@hype/ui/components/alert";
import type { Metadata, Route } from "next";
import { notFound } from "next/navigation";

import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { BackLink } from "@/components/site/back-link";
import { PageContainer } from "@/components/site/page-header";
import { blogHref, patchHref } from "@/components/social/content-cards";
import { ContentDetail, RelatedCard } from "@/components/social/content-detail";
import type { PatchDetail } from "@/components/social/types";
import { apiGetForPage, apiGetOrNull } from "@/lib/api";
import { pageMetadata } from "@/lib/seo";
import { articleNode, htmlText } from "@/lib/seo-schema";
import { firstText, isoOrUndefined } from "@/lib/seo-schema-content";

interface Props {
	params: Promise<{ number: string }>;
}

/** The patch number in the URL; null for a broken escape (`%E0`). */
function numberOf(segment: string): string | null {
	try {
		return decodeURIComponent(segment);
	} catch {
		return null;
	}
}

const path = (n: string) => `/api/social/patches/${encodeURIComponent(n)}`;

const titleOf = (patch: PatchDetail) =>
	`Patch ${patch.number}${patch.title ? ` (${patch.title})` : ""}`;

/** The patch's own description, else its notes' text. */
const descriptionOf = (patch: PatchDetail) =>
	firstText(patch.description, htmlText(patch.html)) ||
	`${titleOf(patch)}: what changed on titan.tf.`;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
	const number = numberOf((await params).number);
	const data = number
		? await apiGetOrNull<{ patch: PatchDetail }>(path(number))
		: null;
	if (!data) {
		return { title: "Patch not found" };
	}
	const { patch } = data;
	return pageMetadata({
		article: { publishedTime: isoOrUndefined(patch.publishedAt) },
		description: descriptionOf(patch),
		// opengraph-image.tsx next to this page shares the banner.
		image: null,
		// Drafts open for editors only; they stay out of search.
		noindex: !patch.visible,
		path: patchHref(patch.number),
		title: titleOf(patch),
		type: "article",
	});
}

export default async function PatchPage({ params }: Props) {
	const number = numberOf((await params).number);
	if (!number) {
		notFound();
	}
	const { patch, canEdit } = await apiGetForPage<{
		patch: PatchDetail;
		canEdit: boolean;
	}>(path(number));
	const pagePath = patchHref(patch.number);
	return (
		<PageContainer className="max-w-3xl">
			<JsonLd
				data={[
					articleNode({
						author: patch.author,
						datePublished: isoOrUndefined(patch.publishedAt),
						description: descriptionOf(patch),
						headline: titleOf(patch),
						image: patch.banner || null,
						path: pagePath,
						type: "TechArticle",
					}),
					breadcrumbList([
						{ name: "Updates", path: "/updates" },
						{ name: "Patch notes", path: "/updates?type=patch" },
						{ name: titleOf(patch), path: pagePath },
					]),
				]}
			/>
			<BackLink href="/updates?type=patch">Patch notes</BackLink>
			<ContentDetail
				author={patch.author}
				banner={patch.banner}
				draftLabel="This patch note is currently not visible to the public."
				editHref={
					(canEdit
						? `/patches/${encodeURIComponent(patch.number)}/edit`
						: undefined) as Route | undefined
				}
				feedPostId={patch.feedPostId}
				html={patch.html}
				kind="patch"
				likeCount={patch.likeCount}
				liked={patch.liked}
				next={
					patch.next
						? {
								href: patchHref(patch.next.number),
								label: `Patch ${patch.next.number}`,
							}
						: null
				}
				previous={
					patch.previous
						? {
								href: patchHref(patch.previous.number),
								label: `Patch ${patch.previous.number}`,
							}
						: null
				}
				publishedAt={patch.publishedAt}
				related={
					<div className="space-y-3">
						{patch.blog ? (
							<RelatedCard
								banner={patch.blog.banner}
								href={blogHref(patch.blog.id)}
								kicker="Blog post"
								title={patch.blog.title}
							/>
						) : null}
						<Alert>
							<AlertDescription>
								Follow upcoming changes in the dev log on the forum and Discord.
							</AlertDescription>
						</Alert>
					</div>
				}
				title={titleOf(patch)}
				viewCount={patch.viewCount}
				viewEndpoint={
					patch.visible
						? `/api/social/patches/${encodeURIComponent(patch.number)}/view`
						: undefined
				}
				visible={patch.visible}
			/>
		</PageContainer>
	);
}
