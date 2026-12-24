import type { Metadata } from "next";

import { UpdatesManager } from "@/components/admin/news/updates-manager";
import { requireAdminRole } from "@/components/admin/require-role";

export const metadata: Metadata = { title: "Updates" };

/**
 * The one place staff write what is new on Titan (#1962): the site, the
 * games, the launcher and Discord. Mods and up.
 */
export default async function AdminUpdatesPage() {
	await requireAdminRole("mod", "/admin/updates");
	return <UpdatesManager />;
}
