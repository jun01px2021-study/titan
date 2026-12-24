import type { Metadata } from "next";

import { AdminShell } from "@/components/servers/admin/admin-shell";
import { LogsPanel } from "@/components/servers/admin/logs-panel";

export const metadata: Metadata = { title: "Server joins" };

export default async function Page() {
	return (
		<AdminShell
			description="Who joined lately, and requests to fill a server."
			minRole="mod"
			title="Server joins"
		>
			<LogsPanel />
		</AdminShell>
	);
}
