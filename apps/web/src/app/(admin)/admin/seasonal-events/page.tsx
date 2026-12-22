import type { Metadata } from "next";

import { SeasonalEventsManager } from "@/components/admin/events/seasonal-manager";
import { requireAdminRole } from "@/components/admin/require-role";
import { PageContainer, PageHeader } from "@/components/site/page-header";

export const metadata: Metadata = { title: "Seasonal events" };

/**
 * The events on /events/seasonal (titantf/titan#144): add, change, hide and
 * delete them. Admins only, like the API it reads and writes
 * (apps/server/src/routes/admin/seasonal-events.ts).
 */
export default async function AdminSeasonalEventsPage() {
	await requireAdminRole("admin", "/admin/seasonal-events");
	return (
		<PageContainer className="max-w-3xl space-y-8">
			<PageHeader
				description="The big events of the year on the Seasonal events page. This page only tells players about an event; starting one is done elsewhere."
				title="Seasonal events"
			/>
			<SeasonalEventsManager />
		</PageContainer>
	);
}
