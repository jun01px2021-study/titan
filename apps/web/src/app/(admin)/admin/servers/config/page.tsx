import type { Metadata } from "next";

import { AdminSettingsSearch } from "@/components/admin/search/admin-settings-search";
import { AdminShell } from "@/components/servers/admin/admin-shell";
import { ConfigPanel } from "@/components/servers/admin/config-panel";

export const metadata: Metadata = { title: "Server settings" };

export default async function Page() {
	return (
		<AdminShell
			description="Discord posts, map downloads, filling empty servers and the welcome boost."
			minRole="root"
			title="Server settings"
		>
			<AdminSettingsSearch>
				<ConfigPanel />
			</AdminSettingsSearch>
		</AdminShell>
	);
}
