import { hasRole } from "@hype/auth/role-rank";
import type { Metadata } from "next";

import { requireAdminRole } from "@/components/admin/require-role";
import { AllServersPage } from "@/components/servers/admin/configs/all-servers-page";
import { ALL_SETTINGS_HREF } from "@/components/servers/admin/server-links";

export const metadata: Metadata = { title: "All servers · Server templates" };

/** The settings every server starts from. Mods look; admins and up edit. */
export default async function Page() {
	const me = await requireAdminRole("mod", ALL_SETTINGS_HREF);
	return (
		<AllServersPage canEdit={hasRole(me.user.role, "admin")} tab="settings" />
	);
}
