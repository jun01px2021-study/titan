import type { Metadata } from "next";

import { StaffPage } from "@/components/admin/kit/surface";
import { SubmissionList } from "@/components/admin/mission-submissions/submission-list";
import { requireAdminRole } from "@/components/admin/require-role";

export const metadata: Metadata = { title: "Mission reviews" };

/** Missions players sent in from the Mission Maker (mod+; a staff vote decides). */
export default async function MissionSubmissionsPage() {
	await requireAdminRole("mod", "/admin/mission-submissions");
	return (
		<StaffPage
			description="Missions players sent in. Read each one here and vote on it: enough votes accept or decline it. You can also ask its maker for changes."
			title="Mission reviews"
		>
			<SubmissionList />
		</StaffPage>
	);
}
