import { hasRole } from "@hype/auth/role-rank";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { isObjectId } from "@/components/admin/items/item-pages";
import { requireAdminRole } from "@/components/admin/require-role";
import { ThemePage } from "@/components/servers/admin/themes/theme-page";

export const metadata: Metadata = { title: "Map theme · Servers admin" };

/** One game server's theme. Mods see it; admins and up choose, like the API. */
export default async function Page({
	params,
}: {
	params: Promise<{ id: string }>;
}) {
	const { id } = await params;
	const me = await requireAdminRole("mod", `/admin/servers/themes/${id}`);
	if (!isObjectId(id)) {
		notFound();
	}
	return <ThemePage canAdmin={hasRole(me.user.role, "admin")} id={id} />;
}
