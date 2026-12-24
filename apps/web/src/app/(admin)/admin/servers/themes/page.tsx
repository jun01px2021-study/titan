import type { Metadata } from "next";

import { StaffPage } from "@/components/admin/kit/surface";
import { requireAdminRole } from "@/components/admin/require-role";
import { ThemesView } from "@/components/servers/admin/themes/themes-view";

export const metadata: Metadata = { title: "Map themes · Servers admin" };

/** Every server with the sky, light and fog its map has now. */
export default async function Page() {
	await requireAdminRole("mod", "/admin/servers/themes");
	return (
		<StaffPage
			description="The sky, light and fog of the map on each game server, and who chose it. Open a server to choose another."
			title="Map themes"
		>
			<ThemesView />
		</StaffPage>
	);
}
