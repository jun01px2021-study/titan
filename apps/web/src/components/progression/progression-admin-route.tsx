import { requireAdminRole } from "@/components/admin/require-role";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { PASS_ADMIN_PAGES, type PassAdminTab } from "@/config/admin-tab-pages";
import { apiGetForPage } from "@/lib/api";

import { ProgressionAdmin } from "./admin";
import type { AdminOverview } from "./admin-shared";

/** Battle passes and seasons for staff (admin+), on one of their tabs. */
export async function ProgressionAdminRoute({ tab }: { tab: PassAdminTab }) {
	const { path } = PASS_ADMIN_PAGES[tab];
	await requireAdminRole("admin", path);
	const data = await apiGetForPage<AdminOverview>(
		"/api/progression/admin/overview",
		undefined,
		{ callbackURL: path }
	);
	return (
		<PageContainer>
			<PageHeader
				description="Battle passes, and the names, bosses, goals, ends and rewards of seasons."
				title="Passes and seasons"
			/>
			<ProgressionAdmin data={data} />
		</PageContainer>
	);
}
