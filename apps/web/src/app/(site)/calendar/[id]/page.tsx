import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { CalendarPostView } from "@/components/events/calendar-views";
import type { CalendarDetail } from "@/components/events/types";
import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { PageContainer } from "@/components/site/page-header";
import { apiGetForPage, apiGetOrNull } from "@/lib/api";
import { CALENDAR_ID_RE, calendarSeo } from "@/lib/og/calendar-model";
import { pageMetadata } from "@/lib/seo";
import { articleNode } from "@/lib/seo-schema";
import { isoOrUndefined } from "@/lib/seo-schema-content";

const load = (id: string) =>
	CALENDAR_ID_RE.test(id)
		? apiGetOrNull<CalendarDetail>(`/api/events/calendar/${id}`)
		: Promise.resolve(null);

const pathOf = (detail: CalendarDetail) => `/calendar/${detail.post.id}`;

export async function generateMetadata({
	params,
}: PageProps<"/calendar/[id]">): Promise<Metadata> {
	const detail = await load((await params).id);
	if (!detail) {
		return { title: "Calendar post not found" };
	}
	const { post } = detail;
	return pageMetadata({
		...calendarSeo(detail),
		article: { publishedTime: isoOrUndefined(post.publishedAt) },
		// opengraph-image.tsx next to this page draws the post's card.
		image: null,
		// Hidden posts open for admins only; they stay out of search.
		noindex: !post.visible,
		path: pathOf(detail),
		type: "article",
	});
}

export default async function CalendarPostPage({
	params,
}: PageProps<"/calendar/[id]">) {
	const { id } = await params;
	if (!CALENDAR_ID_RE.test(id)) {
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
						description: calendarSeo(detail).description,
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
