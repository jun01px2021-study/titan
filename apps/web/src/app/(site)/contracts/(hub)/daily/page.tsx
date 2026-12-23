// The Daily contracts tab: the daily contracts that drop while you play (the
// API's `quest` kind). The old public daily pool is gone: it is staff only, in
// the admin portal (#1268), and its links land here (lib/addresses/account.ts).
import type { Metadata } from "next";

import { HubTab } from "@/components/contracts-hub/hub-route";
import { TAB_HREF, TAB_LINE } from "@/components/contracts-hub/hub-tabs";
import type { PageSearchParams } from "@/lib/search-query";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
	description: TAB_LINE.daily,
	path: TAB_HREF.daily,
	title: "Daily contracts",
});

export default async function DailyPage({
	searchParams,
}: {
	searchParams: Promise<PageSearchParams>;
}) {
	return <HubTab params={await searchParams} tab="daily" />;
}
