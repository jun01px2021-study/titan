import type { Metadata } from "next";

import { StaffActivityOverview } from "@/components/admin/people/staff-activity";
import { requireAdminRole } from "@/components/admin/require-role";

export const metadata: Metadata = { title: "Staff activity" };

/** What everyone on the team did in the last 7 or 30 days (#242). Owners only. */
export default async function StaffActivityPage() {
	await requireAdminRole("root", "/admin/staff/activity");
	return <StaffActivityOverview />;
}
