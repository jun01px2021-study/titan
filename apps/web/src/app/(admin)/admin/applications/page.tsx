import type { Metadata } from "next";

import { AddApplicationButton } from "@/components/admin/applications/application-editor";
import { ApplicationList } from "@/components/admin/applications/application-list";
import { StaffPage } from "@/components/admin/kit/surface";
import { requireAdminRole } from "@/components/admin/require-role";

export const metadata: Metadata = { title: "Staff applications" };

/**
 * Staff applications (mod+, #1363): who applied for which role, its status,
 * and whether they meet the role's requirements (#500). Their tickets stay
 * the conversation but are no longer in the Support tickets list.
 */
export default async function ApplicationsPage() {
	await requireAdminRole("mod", "/admin/applications");
	return (
		<StaffPage
			actions={<AddApplicationButton />}
			description="Players who want to join the team, with their answers."
			title="Staff applications"
		>
			<ApplicationList />
		</StaffPage>
	);
}
