import { plainPlayerName } from "@hype/contracts/colour-codes";
import { htmlToPlainText } from "@hype/contracts/html-text";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";

import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { BackLink } from "@/components/site/back-link";
import { PageContainer } from "@/components/site/page-header";
import type { VoteDetail } from "@/components/workshop/types";
import { VoteDetailView } from "@/components/workshop/vote-detail";
import { apiGetForPage } from "@/lib/api";

import { redirectLegacyId } from "@/lib/legacy-links";
import { voteResultLine } from "@/lib/og/vote-model";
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
	await redirectLegacyId("vote", id, (to) => `/forum/votes/${to}`);
	if (!OBJECT_ID.test(id)) {
		notFound();
	}
	return await apiGetForPage<VoteDetail>(
		`/api/workshop/votes/${id}`,
		undefined,
		{
			callbackURL: `/forum/votes/${id}`,
		}
	);
});

/** "Community vote by Heavy: 312 votes from 280 players." */
function voteFacts({ stats, vote }: VoteDetail): string {
	const kind = vote.official ? "Official vote" : "Community vote";
	const name = plainPlayerName(vote.author.name);
	const votes = plural(stats.votes, "vote");
	const players = plural(stats.uniqueVoters, "player");
	return `${kind} by ${name}: ${votes} from ${players}.`;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
	const detail = await load((await params).id);
	const result = voteResultLine(detail);
	const text = htmlToPlainText(detail.vote.descriptionHtml);
	return pageMetadata({
		description: describe(
			`${voteFacts(detail)}${result ? ` ${result}.` : ""} ${text}`
		),
		// opengraph-image.tsx next to this page draws the vote's card.
		image: null,
		// A deleted vote only staff still open.
		noindex: detail.vote.deleted,
		path: `/forum/votes/${detail.vote.id}`,
		title: `${detail.vote.title} · Votes`,
	});
}

export default async function VotePage({ params }: Props) {
	const { id } = await params;
	const detail = await load(id);
	return (
		<PageContainer>
			<JsonLd
				data={breadcrumbList([
					{ name: "Forum", path: "/forum" },
					{ name: "Votes", path: "/forum/votes" },
					{
						name: detail.vote.title,
						path: `/forum/votes/${detail.vote.id}`,
					},
				])}
			/>
			<BackLink className="mb-4" href="/forum/votes">
				Votes
			</BackLink>
			<VoteDetailView initial={detail} />
		</PageContainer>
	);
}
