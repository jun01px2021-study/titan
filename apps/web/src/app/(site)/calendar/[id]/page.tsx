import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { CalendarPostView } from "@/components/events/calendar-views";
import type { CalendarDetail } from "@/components/events/types";
import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { PageContainer } from "@/components/site/page-header";
import { apiGetForPage, apiGetOrNull } from "@/lib/api";
import { pageMetadata } from "@/lib/seo";
import { articleNode, htmlText } from "@/lib/seo-schema";
import { firstText, isoOrUndefined } from "@/lib/seo-schema-content";

const OBJECT_ID_RE = /^[a-f0-9]{24}$/i;

const load = (id: string) =>
	OBJECT_ID_RE.test(id)
		? apiGetOrNull<CalendarDetail>(`/api/events/calendar/${id}`)
		: Promise.resolve(null);

const pathOf = (detail: CalendarDetail) => `/calendar/${detail.post.id}`;

/** The post's text, else who wrote it. */
const descriptionOf = (detail: CalendarDetail) =>
	firstText(
		htmlText(detail.post.contentHtml),
		detail.post.content,
		detail.author ? `A calendar post by ${detail.author.name}.` : null
	) || `${detail.post.title}, a titan.tf calendar post.`;

export async function generateMetadata({
	params,
}: PageProps<"/calendar/[id]">): Promise<Metadata> {
	const detail = await load((await params).id);
	if (!detail) {
		return { title: "Calendar post not found" };
	}
	const { post } = detail;
	return pageMetadata({
		article: { publishedTime: isoOrUndefined(post.publishedAt) },
		description: descriptionOf(detail),
		image: post.banner ? { url: post.banner } : undefined,
		// Hidden posts open for admins only; they stay out of search.
		noindex: !post.visible,
		path: pathOf(detail),
		title: `${post.title} · Calendar`,
		type: "article",
	});
}

export default async function CalendarPostPage({
	params,
}: PageProps<"/calendar/[id]">) {
	const { id } = await params;
	if (!OBJECT_ID_RE.test(id)) {
		notFound();
	}
	const detail = await apiGetForPage<CalendarDetail>(
		`/api/events/calendar/${id}`,
		undefined,
		{ callbackURL: `/calendar/${id}` }
	);
	const { post } = detail;
	const path = pathOf(detail);
	return (
		<PageContainer className="max-w-3xl">
			<JsonLd
				data={[
					articleNode({
						author: detail.author,
						datePublished: isoOrUndefined(post.publishedAt),
						description: descriptionOf(detail),
						headline: post.title,
						image: post.banner || null,
						path,
						type: "BlogPosting",
					}),
					breadcrumbList([
						{ name: "Calendar", path: "/calendar" },
						{ name: post.title, path },
					]),
				]}
			/>
			<CalendarPostView detail={detail} />
		</PageContainer>
	);
}
