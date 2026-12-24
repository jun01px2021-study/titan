import type { Metadata } from "next";

import { SponsoredQuestQueueRoute } from "@/components/sponsored-quests/admin-queue-route";
import { SPONSORED_QUEST_PAGES } from "@/config/admin-tab-pages";
import type { PageSearchParams } from "@/lib/search-query";

export const metadata: Metadata = {
	title: SPONSORED_QUEST_PAGES.pending.title,
};

export default function Page({
	searchParams,
}: {
	searchParams: Promise<PageSearchParams>;
}) {
	return <SponsoredQuestQueueRoute searchParams={searchParams} tab="pending" />;
}
