import { hasRole } from "@hype/auth/role-rank";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { isObjectId } from "@/components/admin/items/item-pages";
import { requireAdminRole } from "@/components/admin/require-role";
import { TemplatePage } from "@/components/servers/admin/templates/template-page";

export const metadata: Metadata = { title: "Template · Server templates" };

/** One server template, on its map pool. Mods look; admins and up edit. */
export default async function Page({
	params,
}: {
	params: Promise<{ id: string }>;
}) {
	const { id } = await params;
	const me = await requireAdminRole("mod", `/admin/servers/templates/${id}`);
	if (!isObjectId(id)) {
		notFound();
	}
	return (
		<TemplatePage
			canEdit={hasRole(me.user.role, "admin")}
			id={id}
			tab="map-pool"
		/>
	);
}
