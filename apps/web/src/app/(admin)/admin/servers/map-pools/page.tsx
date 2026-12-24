import { hasRole } from "@hype/auth/role-rank";
import type { Metadata } from "next";

import { AdminShell } from "@/components/servers/admin/admin-shell";
import { MapPoolsView } from "@/components/servers/admin/map-pools/pools-view";
import { getMe } from "@/lib/session";

export const metadata: Metadata = { title: "Map pools" };

export default async function Page() {
	const me = await getMe();
	return (
		<AdminShell
			description="Pick the maps and missions, then the servers that play them."
			minRole="mod"
			title="Map pools"
		>
			<MapPoolsView canEdit={hasRole(me?.user.role, "admin")} />
		</AdminShell>
	);
}
