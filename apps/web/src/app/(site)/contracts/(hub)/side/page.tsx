// The Side Hustle tab of the board (#1667): the API's `side` kind, quick favours
// with a short clock and a number of them per day.
import type { Metadata } from "next";

import { HubTab } from "@/components/contracts-hub/hub-route";
import { TAB_HREF, TAB_LINE } from "@/components/contracts-hub/hub-tabs";
import type { PageSearchParams } from "@/lib/search-query";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
	description: TAB_LINE.side,
	path: TAB_HREF.side,
	title: "Side Hustle contracts",
});

export default async function SideHustlePage({
	searchParams,
}: {
	searchParams: Promise<PageSearchParams>;
}) {
	return <HubTab params={await searchParams} tab="side" />;
}
