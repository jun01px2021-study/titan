import { hasRole } from "@hype/auth/role-rank";
import type { Metadata } from "next";

import { StaffPage } from "@/components/admin/kit/surface";
import { requireAdminRole } from "@/components/admin/require-role";
import { WorkshopReviewList } from "@/components/admin/workshop-reviews/review-list";
import { WorkshopReviewSettingsForm } from "@/components/admin/workshop-reviews/review-settings-form";

export const metadata: Metadata = { title: "Workshop reviews" };

/**
 * Staff votes on Workshop submissions, missions and balance changes (mod+).
 * Every vote and reason is open to all staff.
 */
export default async function WorkshopReviewsPage() {
	const me = await requireAdminRole("mod", "/admin/workshop-reviews");
	return (
		<StaffPage
			description="Workshop submissions, missions and balance changes go live by staff vote, never by one person alone. Nobody votes on what they made, and every vote and reason is open to the team."
			title="Workshop reviews"
		>
			<WorkshopReviewList />
			<WorkshopReviewSettingsForm canEdit={hasRole(me.user.role, "root")} />
		</StaffPage>
	);
}
