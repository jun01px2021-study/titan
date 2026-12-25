import type { Metadata } from "next";

import { DailyQuotesManager } from "@/components/admin/daily-quotes/manager";
import { requireAdminAccess } from "@/components/admin/require-role";
import { PageContainer, PageHeader } from "@/components/site/page-header";

export const metadata: Metadata = { title: "Quote of the day" };

/**
 * The quotes of the Today menu and /dailies (titantf/titan#195): staff
 * add, change, switch off and remove them. The API is
 * apps/server/src/routes/admin/daily-quotes.ts.
 */
export default async function AdminDailyQuotesPage() {
	await requireAdminAccess("dailyQuotes", "/admin/daily-quotes");
	return (
		<PageContainer className="space-y-8">
			<PageHeader
				description="One line from TF2 a day, the same on every server. With no quote switched on, nothing shows."
				title="Quote of the day"
			/>
			<DailyQuotesManager />
		</PageContainer>
	);
}
