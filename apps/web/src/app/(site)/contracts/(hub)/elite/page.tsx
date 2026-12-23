// The Elite Class tab of the board (#1667): the API's `class` kind, the hard
// contracts with a level or rank to reach first.
import type { Metadata } from "next";

import { HubTab } from "@/components/contracts-hub/hub-route";
import { TAB_HREF, TAB_LINE } from "@/components/contracts-hub/hub-tabs";
import type { PageSearchParams } from "@/lib/search-query";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
	description: TAB_LINE.elite,
	path: TAB_HREF.elite,
	title: "Elite Class contracts",
});

export default async function EliteClassPage({
	searchParams,
}: {
	searchParams: Promise<PageSearchParams>;
}) {
	return <HubTab params={await searchParams} tab="elite" />;
}
