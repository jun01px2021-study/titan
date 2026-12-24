import { hasRole } from "@hype/auth/role-rank";
import type { Metadata } from "next";

import { AdminShell } from "@/components/servers/admin/admin-shell";
import { TemplatesView } from "@/components/servers/admin/templates/templates-view";
import { getMe } from "@/lib/session";

export const metadata: Metadata = { title: "Server templates" };

export default async function Page() {
	const me = await getMe();
	return (
		<AdminShell
			description="Maps, missions, plugins and settings a server runs. A change is in game after the next map change."
			minRole="mod"
			title="Server templates"
		>
			<TemplatesView canEdit={hasRole(me?.user.role, "admin")} />
		</AdminShell>
	);
}
