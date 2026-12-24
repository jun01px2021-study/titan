import { hasRole } from "@hype/auth/role-rank";
import type { Metadata } from "next";

import { AdminShell } from "@/components/servers/admin/admin-shell";
import { MapWeekView } from "@/components/servers/admin/map-week/map-week-view";
import { getMe } from "@/lib/session";

export const metadata: Metadata = { title: "Map of the week" };

export default async function Page() {
	const me = await getMe();
	return (
		<AdminShell
			description="The map on the home page. Pick it yourself, or it comes from your list each Monday, 00:00 UTC."
			minRole="mod"
			title="Map of the week"
		>
			<MapWeekView canEdit={hasRole(me?.user.role, "admin")} />
		</AdminShell>
	);
}
