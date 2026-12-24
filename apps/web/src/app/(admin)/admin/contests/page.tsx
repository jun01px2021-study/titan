import { hasRole } from "@hype/auth/role-rank";
import type { Metadata } from "next";

import { ContestsManager } from "@/components/admin/contests/manager";
import { StaffPage } from "@/components/admin/kit/surface";
import { requireAdminRole } from "@/components/admin/require-role";

export const metadata: Metadata = { title: "Art contests" };

/**
 * Art contests (#404). Moderators set them up and check the entries; an admin
 * confirms the winner, which puts the art on the site.
 */
export default async function ArtContestsAdminPage() {
	const me = await requireAdminRole("mod", "/admin/contests");
	return (
		<StaffPage
			description="Players send in one picture each and vote. An admin confirms the winner, and the art goes on the site."
			title="Art contests"
		>
			<ContestsManager canConfirm={hasRole(me.user.role, "admin")} />
		</StaffPage>
	);
}
