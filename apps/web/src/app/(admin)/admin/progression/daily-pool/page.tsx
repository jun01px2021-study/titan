// Staff view of the daily contract pool (#1268): every daily contract that can
// drop, the disabled ones and the ones players reported. It was a public view
// of the Contracts page (once /contracts?view=pool); players now see only
// the daily contracts they hold. An admin edits the pool right here (#1699).
import type { Metadata } from "next";

import { requireAdminRole } from "@/components/admin/require-role";
import {
	DAILY_POOL_HREF,
	DailyPool,
} from "@/components/progression/daily-pool";
import type { QuestsResponse } from "@/components/progression/types";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { apiGet } from "@/lib/api";
import {
	type PageSearchParams,
	paramOf,
	searchQueryOf,
} from "@/lib/search-query";

export const metadata: Metadata = { title: "Daily contracts" };

export default async function DailyPoolAdminPage({
	searchParams,
}: {
	searchParams: Promise<PageSearchParams>;
}) {
	await requireAdminRole("mod", DAILY_POOL_HREF);
	const [params, quests] = await Promise.all([
		searchParams,
		apiGet<QuestsResponse>("/api/progression/quests"),
	]);
	return (
		<PageContainer>
			<PageHeader
				description="Every daily contract players can get, with the reported and switched off ones."
				title="Daily contracts"
			/>
			<DailyPool
				query={searchQueryOf(params)}
				quests={quests}
				sort={paramOf(params, "sort")}
			/>
		</PageContainer>
	);
}
