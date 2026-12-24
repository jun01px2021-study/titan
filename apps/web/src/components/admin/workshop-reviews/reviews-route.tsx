import { hasRole } from "@hype/auth/role-rank";

import { StaffPage } from "@/components/admin/kit/surface";
import { requireAdminRole } from "@/components/admin/require-role";
import {
	WORKSHOP_REVIEW_PAGES,
	type WorkshopReviewTab,
} from "@/config/admin-tab-pages";

import { WorkshopReviewTabs } from "./review-tabs";

/**
 * Workshop reviews (mod+), a page per tab: staff votes on submissions,
 * missions and balance changes, open to all staff, and the community votes
 * one moderator accepts or closes (#393).
 */
export async function WorkshopReviewsRoute({
	tab,
}: {
	tab: WorkshopReviewTab;
}) {
	const me = await requireAdminRole("mod", WORKSHOP_REVIEW_PAGES[tab].path);
	return (
		<StaffPage
			description="Workshop submissions, missions and balance changes go live by staff vote, never by one person alone. Nobody votes on what they made, and every vote and reason is open to the team. Community votes need one moderator to accept or close them."
			title="Workshop reviews"
		>
			<WorkshopReviewTabs canEditSettings={hasRole(me.user.role, "root")} />
		</StaffPage>
	);
}
