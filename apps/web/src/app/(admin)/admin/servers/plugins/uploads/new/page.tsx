import type { Metadata } from "next";

import { requireAdminRole } from "@/components/admin/require-role";
import { NewUpload } from "@/components/servers/admin/plugin-uploads/new-upload";

export const metadata: Metadata = {
	title: "Upload a plugin · Servers admin",
};

/** Upload a plugin or its next version: it puts code on servers, so admins only. */
export default async function Page() {
	await requireAdminRole("admin", "/admin/servers/plugins/uploads/new");
	return <NewUpload />;
}
