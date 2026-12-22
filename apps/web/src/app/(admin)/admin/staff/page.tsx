import { hasRole } from "@hype/auth/role-rank";
import type { Metadata } from "next";

import { requireAdminRole } from "@/components/admin/require-role";
import { StaffManager } from "@/components/admin/staff-manager";

export const metadata: Metadata = { title: "Team" };

/**
 * Team (legacy manage.php): one table of the whole team with roles and levels
 * for every staff member (#1333); root also manages who is on it.
 */
export default async function AdminStaffPage() {
	const me = await requireAdminRole("mod", "/admin/staff");
	return (
		<StaffManager
			canManage={hasRole(me.user.role, "root")}
			viewerId={me.user.id}
		/>
	);
}
