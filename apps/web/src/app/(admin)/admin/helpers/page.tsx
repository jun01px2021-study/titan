import type { Metadata } from "next";

import { HelperCandidates } from "@/components/admin/helpers/candidates";
import { StaffPage } from "@/components/admin/kit/surface";
import { requireAdminAccess } from "@/components/admin/require-role";

export const metadata: Metadata = { title: "Helpers" };

/** Players newcomers thank the most (#178): staff look, nothing is given. */
export default async function HelpersAdminPage() {
	await requireAdminAccess("helpers", "/admin/helpers");
	return (
		<StaffPage
			description="Players at the top helper levels, as candidates to talk to. No role is given by itself: look at who thanked them first."
			title="Helpers"
		>
			<HelperCandidates />
		</StaffPage>
	);
}
