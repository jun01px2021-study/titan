import { hasRole } from "@hype/auth/role-rank";
import type { Metadata } from "next";

import { AdminShell } from "@/components/servers/admin/admin-shell";
import { MapWeekView } from "@/components/servers/admin/map-week/map-week-view";
import { getMe } from "@/lib/session";

export const metadata: Metadata = { title: "Map of the week · Servers admin" };

export default async function Page() {
	const me = await getMe();
	return (
		<AdminShell
			description="One map every week on the home page and the Maps page. Pick it yourself, or it comes from your list. A week starts on Monday at 00:00 UTC."
			minRole="mod"
			title="Map of the week"
		>
			<MapWeekView canEdit={hasRole(me?.user.role, "admin")} />
		</AdminShell>
	);
}
