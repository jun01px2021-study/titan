import type { Metadata } from "next";

import { SearchView } from "@/components/core/search-view";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { NOINDEX } from "@/lib/seo";

/** Search results stay out of search engines. */
export const metadata: Metadata = { ...NOINDEX, title: "Search" };

export default async function SearchPage({
	searchParams,
}: {
	searchParams: Promise<{ q?: string }>;
}) {
	const { q } = await searchParams;
	return (
		<PageContainer>
			<PageHeader
				description="Pages, players, items, maps, guilds, help and everything else on the site."
				title="Search"
			/>
			<SearchView initialQuery={(q ?? "").slice(0, 64)} />
		</PageContainer>
	);
}
