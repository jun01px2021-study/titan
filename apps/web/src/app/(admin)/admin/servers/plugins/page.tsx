import { hasRole } from "@hype/auth/role-rank";
import type { Metadata } from "next";

import { StaffPage } from "@/components/admin/kit/surface";
import { requireAdminRole } from "@/components/admin/require-role";
import { UploadPluginButton } from "@/components/servers/admin/plugin-uploads/uploads-view";
import {
	ReloadPluginsButton,
	UploadedPluginsButton,
} from "@/components/servers/admin/plugins/plugins-buttons";
import { PluginsView } from "@/components/servers/admin/plugins/plugins-view";

export const metadata: Metadata = { title: "Plugins · Servers admin" };

/** Every server's plugins, and the way to the ones admins uploaded. */
export default async function Page() {
	const me = await requireAdminRole("mod", "/admin/servers/plugins");
	const canAdmin = hasRole(me.user.role, "admin");
	return (
		<StaffPage
			actions={
				<>
					<UploadedPluginsButton />
					{canAdmin ? <ReloadPluginsButton /> : null}
					{canAdmin ? <UploadPluginButton /> : null}
				</>
			}
			description="What each game server loaded at its last map start. Plugins go on or off in Templates, or in a server's exceptions."
			title="Plugins"
		>
			<PluginsView />
		</StaffPage>
	);
}
