import type { Metadata } from "next";

import { AdminShell } from "@/components/servers/admin/admin-shell";
import { HostsView } from "@/components/servers/admin/hosts/hosts-view";

export const metadata: Metadata = { title: "Server machines" };

export default function Page() {
	return (
		<AdminShell
			description="Status, console, files and backups of each server's machine."
			minRole="mod"
			title="Server machines"
		>
			<HostsView />
		</AdminShell>
	);
}
