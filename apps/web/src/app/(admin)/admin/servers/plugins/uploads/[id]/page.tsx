import { hasRole } from "@hype/auth/role-rank";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { isObjectId } from "@/components/admin/items/item-pages";
import { requireAdminRole } from "@/components/admin/require-role";
import { UploadPage } from "@/components/servers/admin/plugin-uploads/upload-page";

export const metadata: Metadata = { title: "Uploaded plugin · Servers admin" };

/** One uploaded plugin. Mods see it; admins and up change it, like the API. */
export default async function Page({
	params,
}: {
	params: Promise<{ id: string }>;
}) {
	const { id } = await params;
	const me = await requireAdminRole(
		"mod",
		`/admin/servers/plugins/uploads/${id}`
	);
	if (!isObjectId(id)) {
		notFound();
	}
	return <UploadPage canAdmin={hasRole(me.user.role, "admin")} id={id} />;
}
