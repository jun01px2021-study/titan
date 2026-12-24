// Staff review of sponsored quests (daily contracts a sponsor pays for, #174).
import type {
	SponsoredQuestQueue,
	SponsoredQuestQueuePage,
} from "@hype/contracts/sponsored-quests";

import { requireAdminRole } from "@/components/admin/require-role";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { SPONSORED_QUEST_PAGES } from "@/config/admin-tab-pages";
import { apiGetForPage } from "@/lib/api";
import { type PageSearchParams, paramOf } from "@/lib/search-query";

import { SponsoredQuestQueueView } from "./admin-queue";

const PAGE_RE = /^[1-9]\d{0,3}$/;

/** The staff list of sponsored quests (`?q&page`), one page per tab. */
export async function SponsoredQuestQueueRoute({
	searchParams,
	tab,
}: {
	searchParams: Promise<PageSearchParams>;
	tab: SponsoredQuestQueue;
}) {
	const { path } = SPONSORED_QUEST_PAGES[tab];
	await requireAdminRole("mod", path);
	const params = await searchParams;
	const asked = paramOf(params, "page");
	const q = paramOf(params, "q").trim().slice(0, 100);
	const data = await apiGetForPage<SponsoredQuestQueuePage>(
		"/api/sponsored-quests/admin/queue",
		{ page: PAGE_RE.test(asked) ? asked : "1", q, tab },
		{ callbackURL: path }
	);
	return (
		<PageContainer>
			<PageHeader
				description="Daily contracts a sponsor pays for. Ones nobody reviews go back after 72 hours."
				title="Sponsored quests"
			/>
			<SponsoredQuestQueueView data={data} q={q} tab={tab} />
		</PageContainer>
	);
}
