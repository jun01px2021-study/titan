import type { Metadata } from "next";

import { AdminShell } from "@/components/servers/admin/admin-shell";
import { RconPanel } from "@/components/servers/admin/rcon-panel";

export const metadata: Metadata = { title: "Remote commands" };

export default async function Page() {
	return (
		<AdminShell
			description="Run a command on a game server."
			minRole="admin"
			title="Remote commands"
		>
			<RconPanel />
		</AdminShell>
	);
}
