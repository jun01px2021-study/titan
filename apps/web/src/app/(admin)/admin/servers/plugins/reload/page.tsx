import type { Metadata } from "next";

import { requireAdminRole } from "@/components/admin/require-role";
import { ReloadPage } from "@/components/servers/admin/plugin-reload/reload-page";

export const metadata: Metadata = { title: "Reload plugins · Servers admin" };

/** Reload a plugin on running servers: it stops while people play, so admins only. */
export default async function Page() {
	await requireAdminRole("admin", "/admin/servers/plugins/reload");
	return <ReloadPage />;
}
