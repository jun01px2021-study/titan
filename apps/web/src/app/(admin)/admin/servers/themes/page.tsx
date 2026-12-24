import { hasRole } from "@hype/auth/role-rank";
import type { Metadata } from "next";

import { StaffPage } from "@/components/admin/kit/surface";
import { requireAdminRole } from "@/components/admin/require-role";
import { ThemePresets } from "@/components/servers/admin/themes/theme-presets";
import { ThemesView } from "@/components/servers/admin/themes/themes-view";

export const metadata: Metadata = { title: "Map themes · Servers admin" };

/** Every server with the look its map has now, and the presets of staff. */
export default async function Page() {
	const me = await requireAdminRole("mod", "/admin/servers/themes");
	const canAdmin = hasRole(me.user.role, "admin");
	return (
		<StaffPage
			description="The sky, light and fog of the map on each game server, and who chose it. Open a server to choose another."
			title="Map themes"
		>
			<ThemesView canAdmin={canAdmin} />
			<ThemePresets canAdmin={canAdmin} />
		</StaffPage>
	);
}
