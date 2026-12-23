import type { Metadata } from "next";

import { AdminSettingsSearch } from "@/components/admin/search/admin-settings-search";
import { AdminShell } from "@/components/servers/admin/admin-shell";
import { ConfigPanel } from "@/components/servers/admin/config-panel";

export const metadata: Metadata = { title: "Config · Servers admin" };

export default async function Page() {
	return (
		<AdminShell
			description="Discord webhooks, FastDL, Auto seed and the welcome boost."
			minRole="root"
			title="Config"
		>
			<AdminSettingsSearch>
				<ConfigPanel />
			</AdminSettingsSearch>
		</AdminShell>
	);
}
