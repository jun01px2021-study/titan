import type { Metadata } from "next";

import { AddBugReportButton } from "@/components/admin/bug-reports/bug-report-editor";
import { BugReportList } from "@/components/admin/bug-reports/bug-report-list";
import { StaffPage } from "@/components/admin/kit/surface";
import { requireAdminRole } from "@/components/admin/require-role";

export const metadata: Metadata = { title: "Bug reports" };

/**
 * Bug reports (mod+, #1363): bugs, map bugs and exploits, with their
 * severity, area and GitHub issue. They are records of their own, not
 * support tickets (#1629).
 */
export default async function BugReportsPage() {
	await requireAdminRole("mod", "/admin/bug-reports");
	return (
		<StaffPage
			actions={<AddBugReportButton />}
			description="Bugs players reported on the website, in game and to staff. Replies reach the player."
			title="Bug reports"
		>
			<BugReportList />
		</StaffPage>
	);
}
