import type { Metadata } from "next";

import { BountyQueueRoute } from "@/components/player-contracts/admin-queue-route";
import { BOUNTY_QUEUE_PAGES } from "@/config/admin-tab-pages";
import type { PageSearchParams } from "@/lib/search-query";

export const metadata: Metadata = { title: BOUNTY_QUEUE_PAGES.reported.title };

export default function Page({
	searchParams,
}: {
	searchParams: Promise<PageSearchParams>;
}) {
	return <BountyQueueRoute searchParams={searchParams} tab="reported" />;
}
