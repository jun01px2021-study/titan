import type { Metadata } from "next";

import { AdEarningsManager } from "@/components/admin/ad-earnings/manager";
import { StaffPage } from "@/components/admin/kit/surface";
import { requireAdminRole } from "@/components/admin/require-role";

export const metadata: Metadata = { title: "Ad earnings" };

/**
 * /admin/commerce/ad-earnings?days&source&place&view: what ads and sponsors
 * showed and earned per day (titantf/titan#953, admin+). The API is
 * apps/server/src/routes/admin/ad-earnings.ts.
 */
export default async function AdEarningsAdminPage() {
	await requireAdminRole("admin", "/admin/commerce/ad-earnings");
	return (
		<StaffPage
			description="What ads and sponsors showed and earned, per day, server and source. Only what is recorded: a number nobody has is marked, not shown as 0. Days are UTC."
			title="Ad earnings"
		>
			<AdEarningsManager />
		</StaffPage>
	);
}
