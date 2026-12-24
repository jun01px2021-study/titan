import type { Metadata } from "next";

import { requireAdminRole } from "@/components/admin/require-role";
import { AdminSettingsSearch } from "@/components/admin/search/admin-settings-search";
import { StormsPanel } from "@/components/admin/storms/storms-panel";
import { PageContainer, PageHeader } from "@/components/site/page-header";

export const metadata: Metadata = { title: "Overcharge Storms" };

/**
 * The network Overcharge Storms (#1973): how often and how long they come,
 * the hours they are planned in, and every Storm of the week. Admins only,
 * like the API (apps/server/src/routes/admin/storms.ts).
 */
export default async function AdminStormsPage() {
	await requireAdminRole("admin", "/admin/storms");
	return (
		<PageContainer className="space-y-8">
			<PageHeader
				description="For a few minutes special robots come far more often, on every Titan server at the same moment."
				title="Overcharge Storms"
			/>
			<AdminSettingsSearch>
				<StormsPanel />
			</AdminSettingsSearch>
		</PageContainer>
	);
}
