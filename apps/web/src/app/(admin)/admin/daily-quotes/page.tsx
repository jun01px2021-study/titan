import type { Metadata } from "next";

import { DailyQuotesManager } from "@/components/admin/daily-quotes/manager";
import { requireAdminRole } from "@/components/admin/require-role";
import { PageContainer, PageHeader } from "@/components/site/page-header";

export const metadata: Metadata = { title: "Quote of the day" };

/**
 * The quotes of the Today menu and /dailies (titantf/titan#195): moderators
 * add, change, switch off and remove them. The API is
 * apps/server/src/routes/admin/daily-quotes.ts.
 */
export default async function AdminDailyQuotesPage() {
	await requireAdminRole("mod", "/admin/daily-quotes");
	return (
		<PageContainer className="space-y-8">
			<PageHeader
				description="One line spoken in TF2 per UTC day, the same on every server: in the Today menu and on the daily tasks page. With no quote switched on, nothing shows."
				title="Quote of the day"
			/>
			<DailyQuotesManager />
		</PageContainer>
	);
}
