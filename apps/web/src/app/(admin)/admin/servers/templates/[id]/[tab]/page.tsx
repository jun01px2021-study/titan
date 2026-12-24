import { hasRole } from "@hype/auth/role-rank";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { isObjectId } from "@/components/admin/items/item-pages";
import { requireAdminRole } from "@/components/admin/require-role";
import { TemplatePage } from "@/components/servers/admin/templates/template-page";
import { isTemplateTab } from "@/components/servers/admin/templates/template-tabs";

export const metadata: Metadata = { title: "Template · Server templates" };

/** The other tabs of a server template. Mods look; admins and up edit. */
export default async function Page({
	params,
}: {
	params: Promise<{ id: string; tab: string }>;
}) {
	const { id, tab } = await params;
	const me = await requireAdminRole(
		"mod",
		`/admin/servers/templates/${id}/${tab}`
	);
	if (!(isObjectId(id) && isTemplateTab(tab))) {
		notFound();
	}
	return (
		<TemplatePage canEdit={hasRole(me.user.role, "admin")} id={id} tab={tab} />
	);
}
