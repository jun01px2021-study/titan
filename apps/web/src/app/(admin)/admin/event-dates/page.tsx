import type { Metadata } from "next";

import { EventDatesPanel } from "@/components/admin/event-dates-panel";
import { requireAdminRole } from "@/components/admin/require-role";
import { AdminSettingsSearch } from "@/components/admin/search/admin-settings-search";
import { PageContainer, PageHeader } from "@/components/site/page-header";

export const metadata: Metadata = { title: "Event dates" };

/**
 * When running events, passes and seasons end (#872), editable in one place
 * so an extension needs no code change. Admins only, like the API it reads
 * and writes (`GET /api/admin/event-dates`, `PATCH /api/admin/event-dates/:key`,
 * apps/server/src/routes/admin/event-dates.ts).
 */
export default async function AdminEventDatesPage() {
	await requireAdminRole("admin", "/admin/event-dates");
	return (
		<PageContainer className="max-w-3xl space-y-8">
			<PageHeader
				description="Everything running now that has an end date. Move an end here and the site, the API and the game follow."
				title="Event dates"
			/>
			<AdminSettingsSearch>
				<EventDatesPanel />
			</AdminSettingsSearch>
		</PageContainer>
	);
}
