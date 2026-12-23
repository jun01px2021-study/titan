import type { Metadata } from "next";

import { StaffPage } from "@/components/admin/kit/surface";
import { AddReportButton } from "@/components/admin/reports/report-editor";
import { ReportList } from "@/components/admin/reports/report-list";
import { requireAdminRole } from "@/components/admin/require-role";

export const metadata: Metadata = { title: "Reports" };

/**
 * Player and content reports (mod+, #1629): records of their own, no longer
 * in Support tickets.
 */
export default async function ReportsPage() {
	await requireAdminRole("mod", "/admin/reports");
	return (
		<StaffPage
			actions={<AddReportButton />}
			description="Players, posts, comments and trades that were reported on the website and in game. Replies reach the player who reported it."
			title="Reports"
		>
			<ReportList />
		</StaffPage>
	);
}
