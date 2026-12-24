import type { Metadata } from "next";

import { AdminShell } from "@/components/servers/admin/admin-shell";
import { BuildsPanel } from "@/components/servers/admin/builds-panel";

export const metadata: Metadata = { title: "Server versions" };

export default async function Page() {
	return (
		<AdminShell
			description="The Titan version each server runs, and which ones are behind."
			minRole="mod"
			title="Server versions"
		>
			<BuildsPanel />
		</AdminShell>
	);
}
