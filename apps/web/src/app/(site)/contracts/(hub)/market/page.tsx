// The Market tab of the board (#1667, #62): the API's `job` kind, high stakes and a
// long clock. /contracts/bounties, its first address, opens it too.
import type { Metadata } from "next";

import { HubTab } from "@/components/contracts-hub/hub-route";
import { TAB_HREF, TAB_LINE } from "@/components/contracts-hub/hub-tabs";
import type { PageSearchParams } from "@/lib/search-query";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
	description: TAB_LINE.market,
	path: TAB_HREF.market,
	title: "Contract market",
});

export default async function ContractMarketPage({
	searchParams,
}: {
	searchParams: Promise<PageSearchParams>;
}) {
	return <HubTab params={await searchParams} tab="market" />;
}
