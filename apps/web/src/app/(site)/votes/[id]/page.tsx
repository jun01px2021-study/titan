import { htmlToPlainText } from "@hype/contracts/html-text";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";

import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { BackLink } from "@/components/site/back-link";
import { PageContainer } from "@/components/site/page-header";
import type { CommentPage, VoteDetail } from "@/components/workshop/types";
import { VoteDetailView } from "@/components/workshop/vote-detail";
import { apiGetForPage, apiGetOrNull } from "@/lib/api";

import { redirectLegacyId } from "@/lib/legacy-links";
import { describe, pageMetadata } from "@/lib/seo";
import { plural } from "@/lib/seo-schema-social";

interface Props {
	params: Promise<{ id: string }>;
}

const OBJECT_ID = /^[a-f0-9]{24}$/i;

/**
 * The vote for metadata and page: an old numeric link redirects, a
 * malformed or unknown id (or a deleted vote, for anyone but staff) is a
 * 404. One request per render (apiGet dedupes it), so the view is counted once.
 */
const load = cache(async (id: string) => {
	await redirectLegacyId("vote", id, (to) => `/votes/${to}`);
	if (!OBJECT_ID.test(id)) {
		notFound();
	}
	return await apiGetForPage<VoteDetail>(
		`/api/workshop/votes/${id}`,
		undefined,
		{
			callbackURL: `/votes/${id}`,
		}
	);
});

/** "Community vote by Heavy: 312 votes from 280 players." */
function voteFacts({ stats, vote }: VoteDetail): string {
	const kind = vote.official ? "Official vote" : "Community vote";
	return `${kind} by ${vote.author.name}: ${plural(stats.votes, "vote")} from ${plural(stats.uniqueVoters, "player")}.`;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
	const detail = await load((await params).id);
	const text = htmlToPlainText(detail.vote.descriptionHtml);
	return pageMetadata({
		description: describe(`${text ? `${text} ` : ""}${voteFacts(detail)}`),
		image: detail.vote.banner ? { url: detail.vote.banner } : undefined,
		// A deleted vote only staff still open.
		noindex: detail.vote.deleted,
		path: `/votes/${detail.vote.id}`,
		title: `${detail.vote.title} · Votes`,
	});
}

export default async function VotePage({ params }: Props) {
	const { id } = await params;
	const [detail, comments] = await Promise.all([
		load(id),
		// The client shows a retryable error if the first page fails.
		OBJECT_ID.test(id)
			? apiGetOrNull<CommentPage>(`/api/workshop/votes/${id}/comments`).catch(
					() => null
				)
			: null,
	]);
	return (
		<PageContainer>
			<JsonLd
				data={breadcrumbList([
					{ name: "Votes", path: "/votes" },
					{ name: detail.vote.title, path: `/votes/${detail.vote.id}` },
				])}
			/>
			<BackLink className="mb-4" href="/votes">
				Votes
			</BackLink>
			<VoteDetailView initial={detail} initialComments={comments} />
		</PageContainer>
	);
}
