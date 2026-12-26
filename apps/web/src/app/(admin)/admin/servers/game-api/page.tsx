import type { Metadata } from "next";

import { AdminShell } from "@/components/servers/admin/admin-shell";
import { GameApiPanel } from "@/components/servers/admin/game-api-panel";

export const metadata: Metadata = { title: "Server connections" };

/**
 * /admin/servers/game-api?server=<id>: `server` opens that server's sync card
 * (the link in the "Unusual spending" staff notification, #1902). The panel
 * reads it from the address, with its filters.
 */
export default async function Page() {
	return (
		<AdminShell
			description="How each server talks to the site, how far it is trusted, and blocking one."
			minRole="admin"
			title="Server connections"
		>
			<GameApiPanel />
		</AdminShell>
	);
}
