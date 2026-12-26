import {
	FARM_WORLD_SEARCH_MAX,
	type FarmWorldPage,
} from "@hype/contracts/farm-world";
import { buttonVariants } from "@hype/ui/components/button";
import { FlagIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { FarmWorldList } from "@/components/arcade/farm/farm-world-list";
import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { ListSearch } from "@/components/site/list-search";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { apiGetForPage } from "@/lib/api";
import {
	type PageSearchParams,
	paramOf,
	searchQueryOf,
} from "@/lib/search-query";
import { pageMetadata } from "@/lib/seo";

const PATH = "/arcade/farm/world";

export const metadata: Metadata = pageMetadata({
	description:
		"The farm world of Titan Farm: visit the farms of other Team Fortress 2 players, see which crops grow in their beds, and walk on to the farm next door.",
	path: PATH,
	title: "Farm world",
});

/** Every farm to visit. The words and the place in the list are in the URL. */
export default async function FarmWorldPageRoute({
	searchParams,
}: {
	searchParams: Promise<PageSearchParams>;
}) {
	const params = await searchParams;
	const q = searchQueryOf(params).slice(0, FARM_WORLD_SEARCH_MAX).trim();
	const cursor = paramOf(params, "cursor");
	const first = await apiGetForPage<FarmWorldPage>("/api/farm/world", {
		cursor: cursor || undefined,
		q: q || undefined,
	});
	return (
		<PageContainer className="space-y-5">
			<JsonLd
				data={breadcrumbList([
					{ name: "Arcade", path: "/arcade" },
					{ name: "Titan Farm", path: "/arcade/farm" },
					{ name: "Farm world", path: PATH },
				])}
			/>
			<PageHeader
				actions={
					<Link
						className={buttonVariants({
							className: "max-md:min-h-11",
							size: "lg",
							variant: "outline",
						})}
						href="/arcade/farm/guilds"
					>
						<FlagIcon aria-hidden data-icon="inline-start" />
						Guild land
					</Link>
				}
				description="Visit the farms of other players. A farm is listed after its first harvest."
				title="Farm world"
			/>
			<ListSearch
				label="Search farms"
				placeholder="Search by player name or SteamID"
			/>
			<FarmWorldList cursor={cursor} first={first} q={q} />
		</PageContainer>
	);
}
