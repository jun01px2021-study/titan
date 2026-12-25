// Battle passes, and the settings, ends and rewards of the seasons.
import type { Metadata } from "next";

import { requireAdminRole } from "@/components/admin/require-role";
import { ProgressionAdmin } from "@/components/progression/admin";
import type { AdminOverview } from "@/components/progression/admin-shared";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { apiGetForPage } from "@/lib/api";

export const metadata: Metadata = { title: "Passes and seasons" };

export default async function ProgressionAdminPage() {
	await requireAdminRole("admin", "/admin/progression");
	const data = await apiGetForPage<AdminOverview>(
		"/api/progression/admin/overview",
		undefined,
		{ callbackURL: "/admin/progression" }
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
