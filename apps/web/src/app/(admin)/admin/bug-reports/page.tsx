import type { Metadata } from "next";

import { AddBugReportButton } from "@/components/admin/bug-reports/bug-report-editor";
import { BugReportList } from "@/components/admin/bug-reports/bug-report-list";
import { StaffPage } from "@/components/admin/kit/surface";
import { requireAdminRole } from "@/components/admin/require-role";

export const metadata: Metadata = { title: "Bug reports" };

/**
 * Bug reports (mod+, #1363): the tickets of the Bugs categories, with their
 * severity, area and GitHub issue. They are no longer in Support tickets.
 */
export default async function BugReportsPage() {
	await requireAdminRole("mod", "/admin/bug-reports");
	return (
		<StaffPage
			actions={<AddBugReportButton />}
			description="Bugs players reported on the website, in game and to staff. Each one is a ticket, so replies reach the player."
			title="Bug reports"
		>
			<BugReportList />
		</StaffPage>
	);
}
