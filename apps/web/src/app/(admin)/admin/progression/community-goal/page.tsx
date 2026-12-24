import type { Metadata } from "next";

import { CommunityGoalStaff } from "@/components/admin/community-goal/goal-staff";
import { StaffPage } from "@/components/admin/kit/surface";
import { requireAdminRole } from "@/components/admin/require-role";

export const metadata: Metadata = { title: "Community goal" };

export default async function AdminCommunityGoalPage() {
	await requireAdminRole("admin", "/admin/progression/community-goal");
	return (
		<StaffPage
			description="This week's goal, and the numbers from last week behind it."
			title="Community goal"
		>
			<CommunityGoalStaff />
		</StaffPage>
	);
}
