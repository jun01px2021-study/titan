// The Daily tab: the daily contracts that drop while you play (the API's
// `quest` kind). `?view=pool` is the daily pool, every daily contract that
// can drop.
import type { Metadata } from "next";

import { ContractsHeader } from "@/components/contracts-hub/contracts-header";
import { HubTab } from "@/components/contracts-hub/hub-route";
import { TAB_HREF, TAB_LINE } from "@/components/contracts-hub/hub-tabs";
import { QuestPool } from "@/components/contracts-hub/quest-pool";
import type { QuestsResponse } from "@/components/progression/types";
import { PageContainer } from "@/components/site/page-header";
import { apiGet } from "@/lib/api";
import {
	type PageSearchParams,
	paramOf,
	searchQueryOf,
} from "@/lib/search-query";
import { pageMetadata } from "@/lib/seo";

interface Props {
	searchParams: Promise<PageSearchParams>;
}

const isPool = (params: PageSearchParams) => paramOf(params, "view") === "pool";

export async function generateMetadata({
	searchParams,
}: Props): Promise<Metadata> {
	return isPool(await searchParams)
		? {
				description:
					"Every daily contract that can drop while you play on Titan.",
				title: "Daily pool",
			}
		: pageMetadata({
				description: TAB_LINE.daily,
				path: TAB_HREF.daily,
				title: "Daily contracts",
			});
}

export default async function DailyPage({ searchParams }: Props) {
	const params = await searchParams;
	if (isPool(params)) {
		const quests = await apiGet<QuestsResponse>("/api/progression/quests");
		return (
			<PageContainer>
				<ContractsHeader pool tab="daily" />
				<QuestPool query={searchQueryOf(params)} quests={quests} />
			</PageContainer>
		);
	}
	return <HubTab params={params} tab="daily" />;
}
