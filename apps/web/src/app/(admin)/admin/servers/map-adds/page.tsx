import { hasRole } from "@hype/auth/role-rank";
import type { Metadata } from "next";

import { AdminShell } from "@/components/servers/admin/admin-shell";
import { MapAddsView } from "@/components/servers/admin/map-adds/map-adds-view";
import { getMe } from "@/lib/session";

export const metadata: Metadata = { title: "Add maps · Servers admin" };

export default async function Page() {
	const me = await getMe();
	return (
		<AdminShell
			description="Upload a map or take one from the Steam Workshop, and pick the pools and servers that get it."
			minRole="mod"
			title="Add maps"
		>
			<MapAddsView canEdit={hasRole(me?.user.role, "admin")} />
		</AdminShell>
	);
}
