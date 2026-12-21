// The Bounties tab: the bounty board (the API's `job`, `side` and `class`
// kinds), with the side objectives running on the servers over it.
import type { Metadata } from "next";

import { HubTab } from "@/components/contracts-hub/hub-route";
import { TAB_HREF, TAB_LINE } from "@/components/contracts-hub/hub-tabs";
import type { PageSearchParams } from "@/lib/search-query";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
	description: TAB_LINE.bounties,
	path: TAB_HREF.bounties,
	title: "Bounties",
});

export default async function BountiesPage({
	searchParams,
}: {
	searchParams: Promise<PageSearchParams>;
}) {
	return <HubTab params={await searchParams} tab="bounties" />;
}
