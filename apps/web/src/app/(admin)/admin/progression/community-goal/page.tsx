import type { Metadata } from "next";

import { CommunityGoalStaff } from "@/components/admin/community-goal/goal-staff";
import { StaffPage } from "@/components/admin/kit/surface";
import { requireAdminRole } from "@/components/admin/require-role";

export const metadata: Metadata = { title: "Community goal" };

export default async function AdminCommunityGoalPage() {
	await requireAdminRole("admin", "/admin/progression/community-goal");
	return (
		<StaffPage
			description="Each week's goal is made from last week's players: how many play, how many of them help, and what one helper adds."
			title="Community goal"
		>
			<CommunityGoalStaff />
		</StaffPage>
	);
}
