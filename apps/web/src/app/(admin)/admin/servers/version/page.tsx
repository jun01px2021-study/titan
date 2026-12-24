import type { Metadata } from "next";

import { AdminShell } from "@/components/servers/admin/admin-shell";
import { VersionPanel } from "@/components/servers/admin/version-panel";

export const metadata: Metadata = { title: "Required version" };

export default async function Page() {
	return (
		<AdminShell
			description="The Titan version every game server should run."
			minRole="root"
			title="Required version"
		>
			<VersionPanel />
		</AdminShell>
	);
}
