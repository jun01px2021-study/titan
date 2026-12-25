import type { Metadata } from "next";

import { UpdatesManager } from "@/components/admin/news/updates-manager";
import { requireAdminAccess } from "@/components/admin/require-role";

export const metadata: Metadata = { title: "Updates" };

/**
 * The one place staff write what is new on Titan (#1962): the site, the
 * games, the launcher and Discord.
 */
export default async function AdminUpdatesPage() {
	await requireAdminAccess("updates", "/admin/updates");
	return <UpdatesManager />;
}
