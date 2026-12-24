import { CONTEST_TYPE_LABEL } from "@hype/contracts/art-contests";
import type {
	ContestDetail,
	ContestEntriesPage,
} from "@hype/contracts/art-contests-schemas";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";

import { contestPath } from "@/components/contests/contest-queries";
import { ContestView } from "@/components/contests/contest-view";
import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { BackLink } from "@/components/site/back-link";
import { PageContainer } from "@/components/site/page-header";
import { apiGet, apiGetForPage } from "@/lib/api";
import { describe, pageMetadata } from "@/lib/seo";

interface Props {
	params: Promise<{ id: string }>;
}

const OBJECT_ID = /^[a-f0-9]{24}$/;

/** The contest for metadata and page; a malformed or unknown id is a 404. */
const load = cache(async (id: string) => {
	if (!OBJECT_ID.test(id)) {
		notFound();
	}
	return await apiGetForPage<ContestDetail>(contestPath(id), undefined, {
		callbackURL: `/contests/${id}`,
	});
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
	const contest = await load((await params).id);
	return pageMetadata({
		description: describe(
			`${contest.description} ${CONTEST_TYPE_LABEL[contest.type]} contest for players of Titan.`
		),
		// opengraph-image.tsx next to this page shares the winning picture.
		image: null,
		path: `/contests/${contest.id}`,
		title: `${contest.title} · Art contests`,
	});
}

export default async function ArtContestPage({ params }: Props) {
	const { id } = await params;
	const contest = await load(id);
	// Without them the page still opens; the gallery then loads by itself.
	const entries = await apiGet<ContestEntriesPage>(
		`${contestPath(id)}/entries`
	).catch(() => undefined);
	return (
		<PageContainer>
			<JsonLd
				data={breadcrumbList([
					{ name: "Art contests", path: "/contests" },
					{ name: contest.title, path: `/contests/${contest.id}` },
				])}
			/>
			<BackLink className="mb-4" href="/contests">
				Art contests
			</BackLink>
			<ContestView initial={contest} initialEntries={entries} />
		</PageContainer>
	);
}
