import { hasRole } from "@hype/auth/role-rank";
import type { Metadata } from "next";

import { AdminShell } from "@/components/servers/admin/admin-shell";
import { TemplatesView } from "@/components/servers/admin/templates/templates-view";
import { getMe } from "@/lib/session";

export const metadata: Metadata = { title: "Templates · Servers admin" };

export default async function Page() {
	const me = await getMe();
	return (
		<AdminShell
			description="What game servers run: map pool, missions, plugins, settings and game modes, one page each. A change reaches its servers at their next map change."
			minRole="mod"
			title="Templates"
		>
			<TemplatesView canEdit={hasRole(me?.user.role, "admin")} />
		</AdminShell>
	);
}
