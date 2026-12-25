import { hasRole } from "@hype/auth/role-rank";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { isObjectId } from "@/components/admin/items/item-pages";
import { requireAdminRole } from "@/components/admin/require-role";
import { ServerPage } from "@/components/servers/admin/one-server/server-page";

export const metadata: Metadata = { title: "Game server · Game servers" };

/** One game server: its template and what it runs on a map. */
export default async function Page({
	params,
}: {
	params: Promise<{ server: string }>;
}) {
	const { server } = await params;
	const me = await requireAdminRole("mod", `/admin/servers/${server}`);
	if (!isObjectId(server)) {
		notFound();
	}
	return <ServerPage canEdit={hasRole(me.user.role, "admin")} id={server} />;
}
