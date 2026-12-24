import { hasRole } from "@hype/auth/role-rank";
import type { Metadata } from "next";

import { StaffPage } from "@/components/admin/kit/surface";
import { requireAdminRole } from "@/components/admin/require-role";
import { TournamentsManager } from "@/components/admin/tournaments/manager";

export const metadata: Metadata = { title: "Tournaments" };

/** Battle of Titan.TF (#108): nothing runs until an admin starts one. */
export default async function TournamentsAdminPage() {
	const me = await requireAdminRole("admin", "/admin/tournaments");
	return (
		<StaffPage
			description="Set up the rounds and the rewards, then start it. Rounds open and close by themselves."
			title="Tournaments"
		>
			<TournamentsManager isRoot={hasRole(me.user.role, "root")} />
		</StaffPage>
	);
}
